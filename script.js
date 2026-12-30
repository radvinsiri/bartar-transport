const $ = id => document.getElementById(id);

let authMode = "login";
let activeUserId = localStorage.getItem("transport_session") || sessionStorage.getItem("transport_session") || null;
if (activeUserId) localStorage.setItem("transport_session", activeUserId);

function readArray(key) {
    try { const v = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(v) ? v : []; }
    catch { return []; }
}
function writeArray(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
function allUsers() { return readArray("transport_users"); }
function currentUser() { return allUsers().find(u => u.id === activeUserId) || null; }
function dataKey(type) { return `transport_${type}_${activeUserId}`; }
function companies() { return readArray(dataKey("companies")); }
function drivers() { return readArray(dataKey("drivers")); }
function employees() { return readArray(dataKey("employees")); }
function cargoCategories() { return readArray(dataKey("cargoCategories")); }
function bills() { return readArray(dataKey("waybills")); }

function message(id, text, kind = "error") {
    const el = $(id); if (!el) return;
    el.textContent = text; el.className = `message ${kind}`;
}
function clearMessage(id) {
    if (!$(id)) return;
    $(id).textContent = ""; $(id).className = "message";
}

function setAuthMode(mode) {
    authMode = mode; const reg = mode === "register";
    $("name-fields").classList.toggle("hidden", !reg);
    $("confirm-field").classList.toggle("hidden", !reg);
    $("firstName").required = reg; $("lastName").required = reg; $("confirmPassword").required = reg;
    $("form-title").textContent = reg ? "ساخت حساب کاربری" : "خوش آمدید!";
    $("form-description").textContent = reg ? "اطلاعات خود را وارد کنید." : "برای ادامه وارد حساب خود شوید.";
    $("submit-btn").textContent = reg ? "ثبت‌نام" : "ورود به حساب";
    $("login-tab").classList.toggle("active", !reg);
    $("register-tab").classList.toggle("active", reg);
    $("switch-question").textContent = reg ? "قبلاً ثبت‌نام کرده‌اید؟" : "حساب کاربری ندارید؟";
    $("switch-button").textContent = reg ? "وارد شوید" : "ثبت‌نام کنید";
    clearMessage("auth-message");
}

$("login-tab").onclick = () => setAuthMode("login");
$("register-tab").onclick = () => setAuthMode("register");
$("switch-button").onclick = () => setAuthMode(authMode === "login" ? "register" : "login");

$("auth-form").addEventListener("submit", e => {
    e.preventDefault(); clearMessage("auth-message");
    const email = $("email").value.trim().toLowerCase();
    const password = $("password").value;
    const list = allUsers();
    if (authMode === "register") {
        const firstName = $("firstName").value.trim();
        const lastName = $("lastName").value.trim();
        if (!firstName || !lastName) return message("auth-message", "نام و نام خانوادگی را وارد کنید.");
        if (password.length < 8) return message("auth-message", "رمز عبور باید دست‌کم ۸ نویسه باشد.");
        if (password !== $("confirmPassword").value) return message("auth-message", "رمزهای عبور یکسان نیستند.");
        if (list.some(u => String(u.email || "").trim().toLowerCase() === email)) {
            setAuthMode("login"); $("email").value = email; $("password").value = "";
            return message("auth-message", "این ایمیل از پیش حساب دارد.");
        }
        const user = { id: crypto.randomUUID(), firstName, lastName, email, password };
        try {
            list.push(user); writeArray("transport_users", list);
            activeUserId = user.id;
            localStorage.setItem("transport_session", activeUserId);
            sessionStorage.setItem("transport_session", activeUserId);
            showDashboard();
        } catch { message("auth-message", "ذخیره‌سازی مرورگر در دسترس نیست."); }
    } else {
        const user = list.find(u => String(u.email || "").trim().toLowerCase() === email && u.password === password);
        if (!user) return message("auth-message", "ایمیل یا رمز عبور اشتباه است.");
        activeUserId = user.id;
        localStorage.setItem("transport_session", activeUserId);
        sessionStorage.setItem("transport_session", activeUserId);
        showDashboard();
    }
});

function hideViews() { ["auth-section", "dashboard", "waybill-section"].forEach(id => $(id).classList.add("hidden")); }
function showAuth() { hideViews(); $("auth-section").classList.remove("hidden"); }
function showDashboard() {
    if (!currentUser()) return showAuth();
    hideViews(); $("dashboard").classList.remove("hidden");
    $("user-name").textContent = currentUser().firstName || "کاربر";
    updateCounts(); window.scrollTo(0, 0);
}
function logout() {
    activeUserId = null;
    localStorage.removeItem("transport_session");
    sessionStorage.removeItem("transport_session");
    $("auth-form").reset(); setAuthMode("login"); showAuth();
}
function updateCounts() {
    $("company-count").textContent = `${companies().length} شرکت ذخیره شده`;
    $("waybill-count").textContent = `${bills().length} بارنامه ثبت شده`;
}
function openWaybills() {
    if (!currentUser()) return showAuth();
    hideViews(); $("waybill-section").classList.remove("hidden");
    if (!$("billNumber").value) $("billNumber").value = makeBillNumber();
    setIssueDateTime();
    refreshCompanyOptions();
    refreshDriverOptions();
    refreshCargoCategories();
    renderBills();
    setPrintEnabled(false);
    window.scrollTo(0, 0);
}
function backToDashboard() { showDashboard(); }

/* =========================
   مدیریت دایرکتوری‌ها (شرکت، راننده، کارمند، دسته بار)
========================= */

let directoryType = "";
function manageDirectory(type) {
    directoryType = type;
    const cfg = {
        drivers: { title: "مدیریت رانندگان" },
        companies: { title: "مدیریت شرکت‌ها" },
        employees: { title: "مدیریت کارمندان" },
        cargoCategories: { title: "مدیریت دسته‌بندی بار" }
    }[type];
    if (!cfg) return;
    $("directory-title").textContent = cfg.title;
    $("directory-form").classList.add("hidden");
    renderDirectoryList(); $("directory-modal").classList.remove("hidden");
}

function renderDirectoryList() {
    const list = readArray(dataKey(directoryType));
    const box = $("directory-list"); box.replaceChildren();
    const add = document.createElement("button");
    add.type = "button"; add.className = "primary-btn"; add.textContent = "＋ افزودن مورد تازه";
    add.onclick = () => editDirectoryItem(null); box.appendChild(add);
    if (!list.length) {
        const p = document.createElement("p"); p.textContent = "هنوز موردی ثبت نشده است."; box.appendChild(p); return;
    }
    list.forEach(item => {
        const row = document.createElement("div"); row.className = "directory-row";
        const info = document.createElement("div");
        const title = document.createElement("strong"); title.textContent = item.name || "بدون نام";
        const detail = document.createElement("small");
        detail.textContent = directoryType === "drivers"
            ? [item.phone, item.vehicle, item.plate].filter(Boolean).join(" · ")
            : directoryType === "companies"
                ? [item.phone, item.address].filter(Boolean).join(" · ")
                : directoryType === "cargoCategories"
                    ? (item.description || "")
                    : item.role || item.phone || "";
        info.append(title, detail);
        const edit = document.createElement("button");
        edit.type = "button"; edit.className = "soft-btn"; edit.textContent = "ویرایش";
        edit.onclick = () => editDirectoryItem(item.id);
        row.append(info, edit); box.appendChild(row);
    });
}

function editDirectoryItem(id) {
    const cfg = {
        drivers: { fields: [["name","نام راننده"],["nationalId","کد ملی"],["phone","تلفن همراه"],["account","شماره حساب / شبا"],["vehicle","نوع خودرو"],["plate","شماره پلاک"]] },
        companies: { fields: [["name","نام شرکت"],["address","نشانی"],["phone","تلفن"],["nationalId","شناسه ملی / کد اقتصادی"],["postalCode","کد پستی"]] },
        employees: { fields: [["name","نام و نام خانوادگی"],["email","ایمیل"],["phone","تلفن"],["role","سمت / نقش"],["password","رمز عبور کارمند"]] },
        cargoCategories: { fields: [["name","نام دسته‌بندی بار"],["description","توضیحات"]] }
    }[directoryType];
    if (!cfg) return;
    const list = readArray(dataKey(directoryType));
    const old = list.find(x => x.id === id) || { id: crypto.randomUUID() };
    const form = $("directory-form"); form.replaceChildren(); form.classList.remove("hidden");
    cfg.fields.forEach(([key, label]) => {
        const wrap = document.createElement("label"); wrap.textContent = label;
        let input;
        if (directoryType === "drivers" && key === "vehicle") {
            input = document.createElement("select"); input.name = key;
            ["انتخاب نوع خودرو","سواری","وانت","نیسان","خاور","کامیون تک","کامیون جفت","تریلی","سایر"].forEach((v,i) => {
                const op = document.createElement("option"); op.value = i === 0 ? "" : v; op.textContent = v; input.appendChild(op);
            });
            input.value = old[key] || "";
        } else {
            input = document.createElement("input"); input.name = key; input.value = old[key] || "";
        }
        input.required = key === "name" || (directoryType === "employees" && key === "password");
        if (key === "password") {
            input.type = "password";
            input.placeholder = old.password ? "برای تغییر رمز، رمز تازه را بنویسید" : "برای ورود کارمند رمز تعیین کنید";
        }
        wrap.appendChild(input); form.appendChild(wrap);
    });
    const save = document.createElement("button"); save.type = "submit"; save.className = "primary-btn"; save.textContent = "ذخیره اطلاعات";
    const cancel = document.createElement("button"); cancel.type = "button"; cancel.className = "outline-dark-btn"; cancel.textContent = "انصراف";
    cancel.onclick = () => form.classList.add("hidden");
    form.append(save, cancel);
    form.onsubmit = e => {
        e.preventDefault();
        const data = { id: old.id };
        cfg.fields.forEach(([key]) => { data[key] = String(new FormData(form).get(key) || "").trim(); });
        if (directoryType === "employees" && !data.password) data.password = old.password || "";
        if (!data.name) return;
        if (directoryType === "employees" && !data.password) return alert("برای کارمند یک رمز عبور تعیین کنید.");
        const index = list.findIndex(x => x.id === old.id);
        if (index >= 0) list[index] = data; else list.push(data);
        writeArray(dataKey(directoryType), list);
        if (directoryType === "companies") refreshCompanyOptions();
        if (directoryType === "drivers") refreshDriverOptions();
        if (directoryType === "cargoCategories") refreshCargoCategories();
        renderDirectoryList(); form.classList.add("hidden");
    };
}
function closeDirectory() { $("directory-modal").classList.add("hidden"); $("directory-form").classList.add("hidden"); }
$("directory-modal").addEventListener("click", e => { if (e.target === $("directory-modal")) closeDirectory(); });

function showSavedImages() {
    const imgs = readArray(dataKey("bill_images"));
    if (!imgs.length) return alert("هنوز تصویری ذخیره نشده است.");
    const w = window.open("", "_blank"); if (!w) return alert("اجازه بازشدن پنجره را بدهید.");
    w.document.write(`<title>تصویر بارنامه‌ها</title><style>body{font-family:sans-serif;background:#eee;padding:20px}img{display:block;max-width:100%;margin:20px auto;background:white}</style>${imgs.map(x => `<h3>${safeText(x.number)}</h3><img src="${x.image}" alt="${safeText(x.number)}">`).join("")}`);
    w.document.close();
}

function makeBillNumber() {
    const key = dataKey("bill_counter");
    const numericExisting = bills().map(b => Number(String(b.billNumber || "").replace(/[^0-9]/g, ""))).filter(Number.isFinite);
    const highest = Math.max(0, ...numericExisting);
    const stored = Number(localStorage.getItem(key) || "0");
    const next = Math.max(stored, highest) + 1;
    localStorage.setItem(key, String(next));
    return String(next);
}
function localTime() { const d = new Date(); return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`; }
function setIssueDateTime() {
    const d = new Date();
    const dateText = new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    const timeText = localTime();
    $("issueDate").value = dateText; $("issueTime").value = timeText;
    const headerTime = $("headerIssueTime"); if (headerTime) headerTime.textContent = timeText;
    const headerDate = $("issueDateHeader"); if (headerDate) headerDate.textContent = dateText;
}

function refreshCompanyOptions() {
    const dl = $("saved-companies"); if (!dl) return;
    dl.replaceChildren(); companies().forEach(c => { const op = document.createElement("option"); op.value = c.name; dl.appendChild(op); });
}
function refreshDriverOptions() {
    const dl = $("saved-drivers"); if (!dl) return;
    dl.replaceChildren(); drivers().forEach(d => { const op = document.createElement("option"); op.value = d.name; dl.appendChild(op); });
}
function refreshCargoCategories() {
    const dl = $("saved-cargo-categories"); if (!dl) return;
    dl.replaceChildren(); cargoCategories().forEach(c => { const op = document.createElement("option"); op.value = c.name; dl.appendChild(op); });
}
function findCompany(name) {
    return companies().find(c => (c.name || "").trim().toLocaleLowerCase("fa") === name.trim().toLocaleLowerCase("fa"));
}
function fillCompany() {
    const c = findCompany($("companyName").value); if (!c) return;
    for (const [field, key] of [["companyAddress","address"],["companyPhone","phone"],["companyNationalId","nationalId"],["companyPostalCode","postalCode"]]) $(field).value = c[key] || "";
    message("waybill-message", "اطلاعات شرکت بارگذاری شد.", "success");
}
function syncPlate() {
    const v = [$("platePart1").value.trim(), $("plateLetter").value.trim(), $("platePart2").value.trim(), "ایران", $("plateIranCode").value.trim()].filter(Boolean).join(" ");
    $("plateNumber").value = v;
}
function setPlate(value) {
    const m = (value || "").match(/^\s*(\d{1,2})\s*(.*?)\s*(\d{1,3})\s*(?:ایران)?\s*(\d{1,2})?\s*$/);
    if (m) { $("platePart1").value = m[1] || ""; $("plateLetter").value = m[2] || ""; $("platePart2").value = m[3] || ""; $("plateIranCode").value = m[4] || ""; }
    else { $("platePart1").value = ""; $("plateLetter").value = ""; $("platePart2").value = ""; $("plateIranCode").value = ""; }
    syncPlate();
}
["platePart1","plateLetter","platePart2","plateIranCode"].forEach(id => $(id)?.addEventListener("input", syncPlate));
function fillDriver() {
    const name = $("driverName").value.trim().toLocaleLowerCase("fa");
    const d = drivers().find(x => (x.name || "").trim().toLocaleLowerCase("fa") === name);
    if (!d) return;
    for (const [id, key] of [["driverNationalId","nationalId"],["driverPhone","phone"],["driverAccount","account"],["vehicleType","vehicle"]]) $(id).value = d[key] || "";
    setPlate(d.plate || "");
    message("waybill-message", "اطلاعات راننده و پلاک بارگذاری شد.", "success");
}
$("companyName").addEventListener("change", fillCompany);
$("companyName").addEventListener("blur", fillCompany);
$("driverName").addEventListener("change", fillDriver);
$("driverName").addEventListener("blur", fillDriver);

/* =========================
   هزینه‌ها به ریال
========================= */

const moneyIds = ["freightCost","insuranceCost","storageCost","trafficCost","waitingCost","otherCost"];
const digitMap = {"۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9","٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9"};
function digitsToLatin(v) { return String(v).replace(/[۰-۹٠-٩]/g, d => digitMap[d]); }
function numeric(id) { const n = Number(digitsToLatin($(id).value)); return Number.isFinite(n) && n > 0 ? n : 0; }
function totalCost() { return moneyIds.reduce((sum, id) => sum + numeric(id), 0); }
function faNumber(n) { return Math.round(n).toLocaleString("fa-IR"); }

function totalInWords(n) {
    if (!n) return "صفر ریال";
    if (n > 999999999999) return faNumber(n) + " ریال";
    const ones = ["","یک","دو","سه","چهار","پنج","شش","هفت","هشت","نه"];
    const teens = ["ده","یازده","دوازده","سیزده","چهارده","پانزده","شانزده","هفده","هجده","نوزده"];
    const tens = ["","","بیست","سی","چهل","پنجاه","شصت","هفتاد","هشتاد","نود"];
    const hundreds = ["","صد","دویست","سیصد","چهارصد","پانصد","ششصد","هفتصد","هشتصد","نهصد"];
    function under1000(x) {
        let a = [];
        if (x >= 100) { a.push(hundreds[Math.floor(x/100)]); x %= 100; }
        if (x >= 10 && x < 20) { a.push(teens[x-10]); x = 0; }
        else if (x >= 20) { a.push(tens[Math.floor(x/10)]); x %= 10; }
        if (x > 0) a.push(ones[x]);
        return a.join(" و ");
    }
    let parts = [];
    const scales = [["میلیارد",1e9],["میلیون",1e6],["هزار",1e3],["",1]];
    for (const [label,val] of scales) { const chunk = Math.floor(n/val); if (chunk) { parts.push(under1000(chunk) + (label ? " "+label : "")); n %= val; } }
    return parts.join(" و ") + " ریال";
}

function updateTotal() {
    const sum = totalCost();
    $("totalAmount").textContent = faNumber(sum) + " ریال";
    $("totalWords").textContent = totalInWords(sum);
}
moneyIds.forEach(id => $(id)?.addEventListener("input", updateTotal));

/* =========================
   ذخیره شرکت/راننده/دسته‌بار
========================= */

const companyFields = { companyName:"name", companyAddress:"address", companyPhone:"phone", companyNationalId:"nationalId", companyPostalCode:"postalCode" };

function saveDriver() {
    const name = $("driverName").value.trim(); if (!name) return;
    const nationalId = digitsToLatin($("driverNationalId").value.trim());
    if (!/^\d{10}$/.test(nationalId)) return;
    const list = drivers();
    let d = list.find(x => x.name === name) || { id: crypto.randomUUID(), name };
    for (const [id,key] of [["driverNationalId","nationalId"],["driverPhone","phone"],["driverAccount","account"],["vehicleType","vehicle"],["plateNumber","plate"]]) d[key] = $(id).value.trim();
    d.nationalId = nationalId; d.plate = $("plateNumber").value.trim();
    if (!list.some(x => x.id === d.id)) list.push(d);
    writeArray(dataKey("drivers"), list);
}

function saveCompany() {
    const name = $("companyName").value.trim(); if (!name) return;
    const list = companies(); const old = findCompany(name);
    const c = { id: old ? old.id : crypto.randomUUID() };
    for (const [field,key] of Object.entries(companyFields)) c[key] = $(field).value.trim();
    const idx = list.findIndex(x => x.id === c.id);
    if (idx >= 0) list[idx] = c; else list.push(c);
    writeArray(dataKey("companies"), list); refreshCompanyOptions();
}

function saveCargoCategory() {
    const name = $("cargoDescription").value.trim(); if (!name) return;
    const list = cargoCategories();
    if (list.some(c => (c.name || "").trim().toLocaleLowerCase("fa") === name.toLocaleLowerCase("fa"))) return;
    list.push({ id: crypto.randomUUID(), name, description: "" });
    writeArray(dataKey("cargoCategories"), list);
    refreshCargoCategories();
}

/* =========================
   ثبت بارنامه
========================= */

const fieldIds = [
    "billNumber","issueDate","issueTime",
    "companyName","companyAddress","companyPhone","companyNationalId","companyPostalCode",
    "receiverName","receiverAddress","receiverPhone","receiverNationalId","receiverPostalCode",
    "driverName","driverNationalId","driverPhone","driverAccount","vehicleType","plateNumber",
    "cargoDescription","cargoQuantity","cargoWeight","cargoValue","notes",
    ...moneyIds
];

function collectBill() {
    const d = {};
    fieldIds.forEach(id => { d[id] = $(id)?.value?.trim?.() || ""; });
    d.totalAmount = totalCost();
    d.createdAt = new Date().toISOString();
    return d;
}

/* فعال/غیرفعال کردن دکمه چاپ */
function setPrintEnabled(enabled) {
    const btn = $("print-btn");
    if (!btn) return;
    btn.disabled = !enabled;
    btn.title = enabled ? "چاپ بارنامه" : "برای چاپ، ابتدا بارنامه را ذخیره کنید";
}

$("waybill-form").addEventListener("submit", e => {
    e.preventDefault(); if (!currentUser()) return showAuth();
    try {
        setIssueDateTime();
        const requiredDriver = ["driverName","driverNationalId","driverPhone","vehicleType","platePart1","plateLetter","platePart2","plateIranCode"];
        for (const id of requiredDriver) { if (!$(id).value.trim()) { $(id).focus(); throw new Error("لطفاً همه اطلاعات ضروری راننده و پلاک را کامل کنید."); } }
        const nationalId = digitsToLatin($("driverNationalId").value.trim());
        if (!/^\d{10}$/.test(nationalId)) { $("driverNationalId").focus(); throw new Error("کد ملی راننده باید دقیقاً ۱۰ رقم باشد."); }
        const b = collectBill();
        saveCompany(); saveDriver(); saveCargoCategory();
        const list = bills(); if (!b.billNumber) b.billNumber = makeBillNumber();
        list.unshift({ id: crypto.randomUUID(), ...b });
        writeArray(dataKey("waybills"), list);
        message("waybill-message", "بارنامه با موفقیت ذخیره شد. حالا می‌توانید چاپ بگیرید.", "success");
        renderBills(); updateCounts();
        setPrintEnabled(true);
        $("billNumber").value = makeBillNumber();
        setIssueDateTime(); updateTotal();
    } catch (err) { message("waybill-message", err.message || "ذخیره انجام نشد؛ فضای مرورگر را بررسی کنید."); }
});

function resetWaybillForm() {
    if (!confirm("محتوای فرم پاک شود؟")) return;
    $("waybill-form").reset(); $("billNumber").value = makeBillNumber();
    setIssueDateTime(); updateTotal(); clearMessage("waybill-message");
    setPrintEnabled(false);
}

function safeText(v) {
    return String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
}

function renderBills() {
    const body = $("waybill-table-body"); body.replaceChildren();
    const q = $("waybill-search").value.trim().toLocaleLowerCase("fa");
    const list = bills().filter(b => [b.billNumber,b.companyName,b.receiverName,b.cargoDescription].some(v => (v || "").toLocaleLowerCase("fa").includes(q)));
    if (!list.length) {
        const tr = document.createElement("tr"); const td = document.createElement("td");
        td.colSpan = 6; td.textContent = "بارنامه‌ای پیدا نشد."; tr.appendChild(td); body.appendChild(tr); return;
    }
    list.forEach(b => {
        const tr = document.createElement("tr");
        [b.billNumber,b.companyName,b.receiverName,b.cargoDescription,faNumber(Number(b.totalAmount) || 0) + " ریال"].forEach(v => {
            const td = document.createElement("td"); td.textContent = v || "—"; tr.appendChild(td);
        });
        const td = document.createElement("td");
        const p = document.createElement("button"); const d = document.createElement("button");
        p.type = d.type = "button";
        p.className = "table-action print-action"; p.textContent = "چاپ"; p.onclick = () => printSavedBill(b.id);
        d.className = "table-action delete-action"; d.textContent = "حذف"; d.onclick = () => deleteBill(b.id);
        td.append(p, d); tr.appendChild(td); body.appendChild(tr);
    });
}
$("waybill-search").addEventListener("input", renderBills);
function deleteBill(id) {
    if (!confirm("این بارنامه حذف شود؟")) return;
    writeArray(dataKey("waybills"), bills().filter(b => b.id !== id));
    renderBills(); updateCounts();
}

/* =========================
   چاپ: فقط بعد از ذخیره
========================= */
function printCurrentBill() {
    const btn = $("print-btn");
    if (btn && btn.disabled) {
        message("waybill-message", "ابتدا بارنامه را ذخیره کنید، سپس چاپ بگیرید.", "error");
        return;
    }
    updateTotal();
    const imgSection = document.getElementById("bill-image-section");
    if (imgSection) imgSection.classList.add("hidden");
    setTimeout(() => window.print(), 100);
}

function printSavedBill(id) {
    const b = bills().find(x => x.id === id); if (!b) return;
    const old = {};
    fieldIds.forEach(k => { old[k] = $(k)?.value || ""; if ($(k)) $(k).value = b[k] || ""; });
    moneyIds.forEach(k => { if ($(k)) $(k).value = b[k] || 0; });
    updateTotal();
    setTimeout(() => {
        window.print();
        setTimeout(() => {
            fieldIds.forEach(k => { if ($(k)) $(k).value = old[k]; });
            moneyIds.forEach(k => { if ($(k)) $(k).value = old[k]; });
            updateTotal();
        }, 800);
    }, 100);
}

/* =========================
   ساخت تصویر بارنامه
========================= */
async function makeBillImage() {
    const status = $("bill-image-status"); const section = $("bill-image-section"); const preview = $("bill-image-preview");
    if (typeof html2canvas !== "function") { section.classList.remove("hidden"); status.textContent = "کتابخانه ساخت تصویر بارگذاری نشده است."; status.className = "message error"; return; }
    const source = document.querySelector("#waybill-section .bill-sheet"); if (!source) { status.textContent = "بارنامه پیدا نشد."; return; }
    try {
        updateTotal(); section.classList.remove("hidden");
        status.textContent = "در حال ساخت تصویر کامل بارنامه..."; status.className = "message";
        await document.fonts.ready;
        const canvas = await html2canvas(source, { scale: 3, backgroundColor: "#ffffff", useCORS: true, allowTaint: false, logging: false, windowWidth: 1400, scrollX: 0, scrollY: 0 });
        const image = canvas.toDataURL("image/jpeg", 0.98);
        preview.src = image; preview.alt = "بارنامه کامل A5";
        preview.style.width = "100%"; preview.style.maxWidth = "800px"; preview.style.height = "auto"; preview.style.display = "block";
        const saved = readArray(dataKey("bill_images")); saved.unshift({ number: $("billNumber").value, image, createdAt: new Date().toISOString() });
        writeArray(dataKey("bill_images"), saved.slice(0, 20));
        let download = $("bill-image-download");
        if (!download) { download = document.createElement("a"); download.id = "bill-image-download"; section.appendChild(download); }
        download.href = image; download.download = `barname-${$("billNumber").value}.jpg`;
        download.textContent = "دریافت تصویر کامل بارنامه"; download.className = "primary-btn";
        download.style.display = "inline-block"; download.style.margin = "15px";
        status.textContent = "تصویر کامل بارنامه ساخته شد."; status.className = "message success";
        section.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) { console.error(error); status.textContent = "خطا در ساخت تصویر بارنامه."; status.className = "message error"; }
}
function hideBillImage() { $("bill-image-section").classList.add("hidden"); }

/* =========================
   راه‌اندازی اولیه
========================= */
moneyIds.forEach(id => { if ($(id)) $(id).value = "0"; });
$("billNumber").value = makeBillNumber(); setIssueDateTime(); updateTotal();
setPrintEnabled(false);
if (currentUser()) showDashboard(); else showAuth();

/* =========================
   درباره ما و تماس
========================= */
function openInfo(type) {
    const modal = $("info-modal"); const title = $("info-title"); const content = $("info-content");
    if (type === "about") {
        title.textContent = "درباره حمل و نقل برتر";
        content.innerHTML = `<p><strong>حمل و نقل برتر</strong> با هدف فراهم‌کردن تجربه‌ای مطمئن و آسان در جابه‌جایی کالا فعالیت می‌کند.</p><div class="info-highlight"><strong>چرا باربری برتر؟</strong><p>• پیگیری و هماهنگی برای جابه‌جایی بار<br>• توجه به زمان‌بندی و سلامت محموله<br>• ارتباط روشن و پاسخ‌گویی به مشتریان<br>• همراهی با کسب‌وکارها از مبدأ تا مقصد</p></div><p><em>بار شما، امانت ما؛ اعتماد شما، سرمایه ماست.</em></p>`;
    } else {
        title.textContent = "تماس با حمل و نقل برتر";
        content.innerHTML = `<p>برای هماهنگی حمل بار، دریافت راهنمایی یا پرسیدن درباره خدمات، با ما تماس بگیرید.</p><div class="info-highlight"><div class="contact-line"><strong>تلفن همراه:</strong> <a href="tel:09123459918" dir="ltr">09123459918</a></div><div class="contact-line"><strong>تلفن ثابت:</strong> <a href="tel:02136425000" dir="ltr">02136425000</a></div><div class="contact-line"><strong>نشانی:</strong> تهران، شریف‌آباد، ابتدای ورودی شهرک صنعتی عباس‌آباد، سمت چپ</div></div><p><strong>باربری برتر؛ همراه مطمئن شما در مسیر حمل‌ونقل.</strong></p>`;
    }
    modal.classList.remove("hidden");
}
function closeInfo() { $("info-modal").classList.add("hidden"); }
$("info-modal").addEventListener("click", e => { if (e.target === $("info-modal")) closeInfo(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") { closeInfo(); closeDirectory(); } });
