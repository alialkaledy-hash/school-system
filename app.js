let db = null;
const proto = 'https://';
const projRef = 'mjaqbngehvxmvldqjawu';
const SUPABASE_URL = proto + projRef + '.supabase.co';
const SUPABASE_KEY = 'sb_publishable_ImKWOviF5IoxIPhD1VLiMg_x14gcfIe';

const defaultPhotoSVG = "data:image/svg+xml,%3Csvg xmlns='http://w3.org' width='120' height='135'%3E%3Crect width='100%25' height='100%25' fill='%23e2e8f0'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%2364748b' font-size='13'%3Eصورة الطالب%3C/text%3E%3C/svg%3E";

let cachedStages = [];
let cachedSections = [];
let cachedSubjects = [];
let cachedTeachers = [];
let cachedStageFees = [];
let cachedFinanceTxs = [];

let currentStage = 'السادس';
let currentSection = 'أ';
let selectedFilterStages = [];
let selectedFilterSections = [];
let activeStudentCardStage = '';
let showEmptyStagesInBanner = false;

let gradeRules = {
    imtiyaz: 95,
    jayyidJiddan: 90,
    jayyid: 80,
    mutawassit: 70,
    passMin: 50,
    maxMukmil: 3
};

function loadSchoolSettings() {
    const savedName = localStorage.getItem('custom_school_name');
    if (savedName) {
        const titleEl = document.getElementById('displaySchoolName');
        if (titleEl) titleEl.innerText = '🏫 ' + savedName;
        document.title = savedName;
    }
}

function editSchoolName() {
    const current = localStorage.getItem('custom_school_name') || 'نظام المدرسة الذكية';
    const newName = prompt('اكتب اسم المدرسة الجديد ليظهر في أعلى النظام وفي جميع السجلات والمطبوعات:', current);
    if (newName && newName.trim()) {
        localStorage.setItem('custom_school_name', newName.trim());
        loadSchoolSettings();
        showAlert('✅ تم تحديث اسم المدرسة إلى: ' + newName.trim());
    }
}

function loadGradeRules() {
    try {
        const saved = localStorage.getItem('school_grade_rules');
        if (saved) gradeRules = { ...gradeRules, ...JSON.parse(saved) };
    } catch (e) {}
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal('ruleImtiyaz', gradeRules.imtiyaz);
    setVal('ruleJayyidJiddan', gradeRules.jayyidJiddan);
    setVal('ruleJayyid', gradeRules.jayyid);
    setVal('ruleMutawassit', gradeRules.mutawassit);
    setVal('rulePassMin', gradeRules.passMin);
    setVal('ruleMaxMukmil', gradeRules.maxMukmil);
    updateResultsFilterDropdown();
}

function updateResultsFilterDropdown() {
    const sel = document.getElementById('resTabFilterStatus');
    if (!sel) return;
    const prev = sel.value || 'ALL';
    sel.innerHTML =
        '<option value="ALL">عرض جميع الطلبة</option>' +
        '<option value="PASSED">الناجحون فقط (بجميع التقديرات)</option>' +
        '<option value="امتياز">تقدير: امتياز (' + gradeRules.imtiyaz + ' فما فوق)</option>' +
        '<option value="جيد جداً">تقدير: جيد جداً (' + gradeRules.jayyidJiddan + ' إلى ' + (gradeRules.imtiyaz - 0.1).toFixed(1) + ')</option>' +
        '<option value="جيد">تقدير: جيد (' + gradeRules.jayyid + ' إلى ' + (gradeRules.jayyidJiddan - 0.1).toFixed(1) + ')</option>' +
        '<option value="متوسط">تقدير: متوسط (' + gradeRules.mutawassit + ' إلى ' + (gradeRules.jayyid - 0.1).toFixed(1) + ')</option>' +
        '<option value="مقبول">تقدير: مقبول (' + gradeRules.passMin + ' إلى ' + (gradeRules.mutawassit - 0.1).toFixed(1) + ')</option>' +
        '<option value="مكمل">المكملون فقط (1 إلى ' + gradeRules.maxMukmil + ' دروس)</option>' +
        '<option value="راسب">الراسبون فقط (أكثر من ' + gradeRules.maxMukmil + ' دروس)</option>';
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
}

async function applyAndSaveGradeRules() {
    gradeRules.imtiyaz = parseFloat(toEnglishDigits(document.getElementById('ruleImtiyaz').value)) || 95;
    gradeRules.jayyidJiddan = parseFloat(toEnglishDigits(document.getElementById('ruleJayyidJiddan').value)) || 90;
    gradeRules.jayyid = parseFloat(toEnglishDigits(document.getElementById('ruleJayyid').value)) || 80;
    gradeRules.mutawassit = parseFloat(toEnglishDigits(document.getElementById('ruleMutawassit').value)) || 70;
    gradeRules.passMin = parseFloat(toEnglishDigits(document.getElementById('rulePassMin').value)) || 50;
    gradeRules.maxMukmil = parseInt(toEnglishDigits(document.getElementById('ruleMaxMukmil').value)) || 3;

    localStorage.setItem('school_grade_rules', JSON.stringify(gradeRules));
    updateResultsFilterDropdown();
    showAlert('✅ تم حفظ وتطبيق ضوابط النجاح والتقدير الجديدة!');
    await generateResultsReport();
}

async function resetGradeRules() {
    gradeRules = { imtiyaz: 95, jayyidJiddan: 90, jayyid: 80, mutawassit: 70, passMin: 50, maxMukmil: 3 };
    localStorage.setItem('school_grade_rules', JSON.stringify(gradeRules));
    loadGradeRules();
    showAlert('↺ تمت إعادة الضوابط إلى القيم الافتراضية');
    await generateResultsReport();
}

document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
        exitAllFullscreenPanes();
    }
});

function exitAllFullscreenPanes() {
    const fullPanes = document.querySelectorAll('.pane-fullscreen');
    if (fullPanes.length > 0) {
        fullPanes.forEach(p => p.classList.remove('pane-fullscreen'));
        document.querySelectorAll('.fs-toggle-btn').forEach(btn => {
            btn.innerText = '⛶ شاشة كاملة';
            btn.style.background = '#2563eb';
        });
    }
}

(function initSupabase() {
    loadSchoolSettings();
    loadGradeRules();
    const s = document.createElement('script');
    s.src = proto + 'cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
    s.onload = async function() {
        db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        await syncAllLookups();
        selectedFilterStages = [currentStage];
        selectedFilterSections = cachedSections.map(sec => sec.section_name);
        await renderTopStatsBanner();
        activeStudentCardStage = document.getElementById('stStage').value || currentStage;
        renderStudentCardStagePills();
        renderStudentGradesGrid([]);
        updateStudentResultHeader();
        setTodayDatesForFinance();
    };
    document.head.appendChild(s);
})();

async function renderTopStatsBanner(preloadedStudents = null) {
    const banner = document.getElementById('topStatsBanner');
    if (!banner || !db) return;

    let studentsList = preloadedStudents;
    if (!studentsList) {
        const { data } = await db.from('students').select('id, stage_name, section_name');
        studentsList = data || [];
    }

    let html = '<span class="stat-pill-box stat-pill-total">👥 إجمالي طلاب المدرسة: ' + studentsList.length + '</span>';

    cachedStages.forEach(st => {
        const inStage = studentsList.filter(s => normalizeArabic(s.stage_name) === normalizeArabic(st.stage_name));
        if (!showEmptyStagesInBanner && inStage.length === 0) return;

        const secParts = cachedSections.map(sec => {
            const cnt = inStage.filter(s => (s.section_name || 'أ').trim() === sec.section_name).length;
            return cnt > 0 ? ('شعبة ' + sec.section_name + ': <b>' + cnt + '</b>') : null;
        }).filter(Boolean).join(' • ');

        const isSelected = selectedFilterStages.includes(st.stage_name) ? 'border-color:#2563eb; background:#eff6ff;' : '';
        html += '<div class="stat-pill-box" style="' + isSelected + '" onclick="quickJumpToStage(\'' + st.stage_name + '\')" title="انقر لعرض هذه المرحلة وشُعبها">' +
            '<b style="color:#1e3a8a;">' + st.stage_name + ' (' + inStage.length + ')</b>' +
            (secParts ? '<span style="color:#475569; font-size:12px;">[' + secParts + ']</span>' : '') +
        '</div>';
    });

    html += '<button type="button" class="btn-sm no-print" style="background:#64748b; font-size:11.5px; padding:4px 8px; margin-right:auto;" onclick="toggleBannerEmptyStages()">' +
        (showEmptyStagesInBanner ? 'إخفاء الفارغة 🔼' : 'عرض كل المراحل 🔽') +
    '</button>';

    banner.innerHTML = html;
}

function toggleBannerEmptyStages() {
    showEmptyStagesInBanner = !showEmptyStagesInBanner;
    renderTopStatsBanner();
}

async function quickJumpToStage(stageName) {
    currentStage = stageName;
    selectedFilterStages = [stageName];
    selectedFilterSections = cachedSections.map(sec => sec.section_name);
    switchTab('sections');
}

function setTodayDatesForFinance() {
    const today = new Date().toISOString().split('T')[0];
    const incDate = document.getElementById('finIncomeDate');
    const expDate = document.getElementById('finExpenseDate');
    if (incDate && !incDate.value) incDate.value = today;
    if (expDate && !expDate.value) expDate.value = today;
}

function showAlert(msg, isErr = false) {
    const box = document.getElementById('alertBox');
    box.style.display = 'block';
    box.style.background = isErr ? '#dc2626' : '#16a34a';
    box.style.color = '#ffffff';
    box.innerText = msg;
    setTimeout(() => { box.style.display = 'none'; }, 3500);
}

function updateStudentResultHeader() {
    const nameEl = document.getElementById('stName');
    const secEl = document.getElementById('stSection');
    if (!nameEl) return;

    document.getElementById('resHeaderName').innerText = nameEl.value.trim() || 'طالب جديد';
    document.getElementById('resHeaderStage').innerText = activeStudentCardStage || '-';
    document.getElementById('resHeaderSection').innerText = secEl && secEl.value ? ('شعبة ' + secEl.value) : '-';
}

function togglePaneFullscreen(paneId, btnEl) {
    const pane = document.getElementById(paneId);
    if (!pane) return;
    if (paneId === 'pane-st-left') updateStudentResultHeader();
    const isFull = pane.classList.toggle('pane-fullscreen');
    if (btnEl) {
        btnEl.innerText = isFull ? '🗗 تصغير الشاشة (Esc)' : '⛶ شاشة كاملة';
        btnEl.style.background = isFull ? '#dc2626' : '#2563eb';
    }
}

function normalizeArabic(text) {
    if (!text) return '';
    return text.toString().trim().toLowerCase()
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي');
}

function toEnglishDigits(str) {
    if (str === null || str === undefined) return '';
    return str.toString().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
}

function formatMoney(num) {
    const n = parseFloat(num) || 0;
    return n.toLocaleString('en-US');
}

function previewLocalImage(input, imgId) {
    if (input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = e => { document.getElementById(imgId).src = e.target.result; };
        reader.readAsDataURL(input.files[0]);
    }
}

function printElement(elementId) {
    if (elementId === 'pane-st-left') updateStudentResultHeader();
    document.querySelectorAll('.print-target').forEach(el => el.classList.remove('print-target'));
    document.getElementById(elementId).classList.add('print-target');
    window.print();
}

function switchTab(tabName) {
    exitAllFullscreenPanes();
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('sec-' + tabName).classList.add('active');
    document.getElementById('tab-' + tabName).classList.add('active');

    renderTopStatsBanner();

    if (tabName === 'students') {
        activeStudentCardStage = document.getElementById('stStage').value || currentStage;
        renderStudentCardStagePills();
        updateStudentResultHeader();
    }
    if (tabName === 'sections') loadSectionsDashboard();
    if (tabName === 'teachers') loadTeachersList();
    if (tabName === 'subjects') initSubjectsTab();
    if (tabName === 'results') initResultsTab();
    if (tabName === 'finance') initFinanceTab();
    if (tabName === 'backup') initBackupTab();
}

async function uploadPhoto(fileInputId) {
    if (!db) return null;
    const input = document.getElementById(fileInputId);
    if (!input || !input.files || input.files.length === 0) return null;
    try {
        const file = input.files[0];
        const fileName = Date.now() + '_' + Math.random().toString(36).substring(2, 7) + '.' + file.name.split('.').pop();
        const { error } = await db.storage.from('school-docs').upload(fileName, file);
        if (error) return null;
        const { data } = db.storage.from('school-docs').getPublicUrl(fileName);
        return data.publicUrl;
    } catch (e) { return null; }
}

async function syncAllLookups() {
    if (!db) return;
    const [stRes, secRes, subRes] = await Promise.all([
        db.from('stages').select('*').order('id'),
        db.from('sections').select('*').order('id'),
        db.from('subjects').select('*').order('id')
    ]);

    cachedStages = stRes.data && stRes.data.length > 0 ? stRes.data : [
        { id: 1, stage_name: 'الأول' }, { id: 2, stage_name: 'الثاني' }, { id: 3, stage_name: 'الثالث' },
        { id: 4, stage_name: 'الرابع' }, { id: 5, stage_name: 'الخامس' }, { id: 6, stage_name: 'السادس' }
    ];
    cachedSections = secRes.data && secRes.data.length > 0 ? secRes.data : [
        { id: 1, section_name: 'أ' }, { id: 2, section_name: 'ب' }, { id: 3, section_name: 'ج' },
        { id: 4, section_name: 'د' }, { id: 5, section_name: 'هـ' }
    ];
    cachedSubjects = subRes.data && subRes.data.length > 0 ? subRes.data : [
        { id: 1, subject_name: 'التربية الإسلامية' }, { id: 2, subject_name: 'اللغة العربية' },
        { id: 3, subject_name: 'اللغة الإنجليزية' }, { id: 4, subject_name: 'الرياضيات' },
        { id: 5, subject_name: 'العلوم' }, { id: 6, subject_name: 'الاجتماعيات' }
    ];

    if (!cachedStages.some(s => s.stage_name === currentStage)) currentStage = cachedStages[0].stage_name;
    if (!cachedSections.some(s => s.section_name === currentSection)) currentSection = cachedSections[0].section_name;

    const stageOptions = cachedStages.map(s => '<option value="' + s.stage_name + '">' + s.stage_name + '</option>').join('');
    const secOptions = cachedSections.map(s => '<option value="' + s.section_name + '">شعبة ' + s.section_name + '</option>').join('');
    const subOptions = cachedSubjects.map(s => '<option value="' + s.subject_name + '">' + s.subject_name + '</option>').join('');

    ['stStage', 'subTabStageSelect', 'finStageSelect', 'secTabStageCombo'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            const prev = el.value;
            el.innerHTML = (id === 'subTabStageSelect' ? '<option value="ALL_STAGES">جميع المراحل الدراسية</option>' : '') + stageOptions;
            if (prev && [...el.options].some(o => o.value === prev)) el.value = prev;
        }
    });

    ['stSection', 'secTabSectionCombo'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            const prev = el.value;
            el.innerHTML = secOptions;
            if (prev && [...el.options].some(o => o.value === prev)) el.value = prev;
        }
    });

    const secTabSubEl = document.getElementById('secTabSubjectCombo');
    if (secTabSubEl) {
        const prev = secTabSubEl.value;
        secTabSubEl.innerHTML = subOptions;
        if (prev && [...secTabSubEl.options].some(o => o.value === prev)) secTabSubEl.value = prev;
    }

    const subTabSecEl = document.getElementById('subTabSectionSelect');
    if (subTabSecEl) {
        const prevSec = subTabSecEl.value;
        subTabSecEl.innerHTML = '<option value="ALL">جميع الشُعب</option>' + secOptions;
        if (prevSec) subTabSecEl.value = prevSec;
    }

    const subTabSubEl = document.getElementById('subTabSubjectSelect');
    if (subTabSubEl) {
        const prevSub = subTabSubEl.value;
        subTabSubEl.innerHTML = subOptions;
        if (prevSub && [...subTabSubEl.options].some(o => o.value === prevSub)) subTabSubEl.value = prevSub;
    }

    const resStageEl = document.getElementById('resTabStageSelect');
    if (resStageEl) {
        const prevResSt = resStageEl.value;
        resStageEl.innerHTML = stageOptions + '<option value="ALL_STAGES">جميع المراحل الدراسية (إحصاء عام للمدرسة)</option>';
        if (prevResSt && [...resStageEl.options].some(o => o.value === prevResSt)) resStageEl.value = prevResSt;
    }

    const resSecEl = document.getElementById('resTabSectionSelect');
    if (resSecEl) {
        const prevResSec = resSecEl.value;
        resSecEl.innerHTML = '<option value="ALL">جميع الشُعب</option>' + secOptions;
        if (prevResSec && [...resSecEl.options].some(o => o.value === prevResSec)) resSecEl.value = prevResSec;
    }

    renderTeacherCheckboxes();
    renderStudentCardStagePills();
    updateStudentResultHeader();
}
// =========================================================================
// الواجهة 1: البطاقة المدرسية للطالب
// =========================================================================

function renderStudentCardStagePills() {
    const bar = document.getElementById('studentCardStagePills');
    if (!bar) return;
    if (!activeStudentCardStage && cachedStages.length > 0) {
        activeStudentCardStage = document.getElementById('stStage')?.value || cachedStages[0].stage_name;
    }
    bar.innerHTML = cachedStages.map(st => {
        const isActive = normalizeArabic(st.stage_name) === normalizeArabic(activeStudentCardStage) ? 'active' : '';
        return '<button type="button" class="sec-pill ' + isActive + '" onclick="switchStudentCardStage(\'' + st.stage_name + '\')">' + st.stage_name + '</button>';
    }).join('');
}

async function onStudentStageChanged() {
    const selected = document.getElementById('stStage').value;
    await switchStudentCardStage(selected);
}

async function switchStudentCardStage(stageName) {
    activeStudentCardStage = stageName;
    renderStudentCardStagePills();
    updateStudentResultHeader();

    const studentId = document.getElementById('editingStudentId').value;
    if (!studentId || !db) {
        renderStudentGradesGrid([]);
        return;
    }

    const { data: grades } = await db.from('student_grades').select('*').eq('student_id', studentId);
    const filtered = (grades || []).filter(g => {
        if (!g.stage_name) return normalizeArabic(stageName) === normalizeArabic(document.getElementById('stStage').value);
        return normalizeArabic(g.stage_name) === normalizeArabic(stageName);
    });
    renderStudentGradesGrid(filtered);
}

async function quickAddStageFromStudentCard() {
    if (!db) return;
    const name = prompt('اكتب اسم المرحلة الدراسية الجديدة لإضافتها للطالب (مثلاً: الأول المتوسط):');
    if (!name || !name.trim()) return;
    const clean = name.trim();
    await db.from('stages').insert([{ stage_name: clean }]);
    await syncAllLookups();
    await renderTopStatsBanner();
    document.getElementById('stStage').value = clean;
    await switchStudentCardStage(clean);
    showAlert('✅ تمت إضافة مرحلة (' + clean + ') وتفعيلها للطالب');
}

async function searchStudentsLive() {
    if (!db) return;
    const rawQ = document.getElementById('searchStudentInput').value.trim();
    const drop = document.getElementById('searchStudentDropdown');
    if (!rawQ) { drop.innerHTML = ''; return; }

    const { data, error } = await db.from('students').select('*').order('full_name');
    if (error) {
        drop.innerHTML = '<p style="color:#dc2626; font-size:13px;">خطأ: ' + error.message + '</p>';
        return;
    }

    const normQ = normalizeArabic(rawQ);
    const matches = (data || []).filter(s => normalizeArabic(s.full_name).includes(normQ));

    if (matches.length === 0) {
        drop.innerHTML = '<p style="color:#64748b; font-size:13px; margin:6px 0 0 0;">لا يوجد طالب بهذا الاسم.</p>';
        return;
    }

    drop.innerHTML = matches.map(s =>
        '<div style="background:#fff; border:2px solid #93c5fd; padding:8px 10px; border-radius:8px; margin-top:6px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">' +
            '<div>' +
                '<strong style="font-size:15px; color:#0f172a;">👤 ' + s.full_name + '</strong>' +
                '<span style="color:#475569; font-size:13px; margin-right:6px;">(' + (s.stage_name || '-') + ' / شعبة ' + (s.section_name || 'أ') + ')</span>' +
            '</div>' +
            '<div style="display:flex; gap:5px;">' +
                '<button type="button" class="btn-sm" style="background:#2563eb;" onclick="loadStudentToForm(' + s.id + ')">✏️ عرض وتعديل</button>' +
                '<button type="button" class="btn-sm" style="background:#dc2626;" onclick="deleteStudentRecord(' + s.id + ', \'' + s.full_name + '\')">🗑️ حذف</button>' +
            '</div>' +
        '</div>'
    ).join('');
}

async function deleteStudentRecord(studentId, studentName) {
    if (!db || !confirm('هل أنت متأكد من حذف قيد الطالب (' + studentName + ') نهائياً؟')) return;
    await db.from('students').delete().eq('id', studentId);
    showAlert('تم حذف قيد الطالب (' + studentName + ') بنجاح');
    await renderTopStatsBanner();
    searchStudentsLive();
    if (document.getElementById('editingStudentId').value == studentId) resetStudentForm();
}

function resetStudentForm() {
    document.getElementById('editingStudentId').value = '';
    document.getElementById('studentFormHeader').innerText = '🪪 البطاقة المدرسية للطالب';
    ['stName', 'stAge', 'stPhone', 'stAddress', 'stNotes', 'fileStPhoto', 'searchStudentInput'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('stPresentDays').value = 0;
    document.getElementById('stAbsentDays').value = 0;
    document.getElementById('searchStudentDropdown').innerHTML = '';
    document.getElementById('stPhotoPreview').src = defaultPhotoSVG;
    activeStudentCardStage = document.getElementById('stStage').value || currentStage;
    renderStudentCardStagePills();
    renderStudentGradesGrid([]);
    updateStudentResultHeader();
    document.getElementById('stName').focus();
}

async function loadStudentToForm(studentId) {
    if (!db) return;
    await syncAllLookups();
    const { data: s } = await db.from('students').select('*').eq('id', studentId).single();
    if (!s) return;

    document.getElementById('editingStudentId').value = s.id;
    document.getElementById('studentFormHeader').innerText = '🪪 بطاقة الطالب: ' + s.full_name;
    document.getElementById('stName').value = s.full_name || '';

    const stStageEl = document.getElementById('stStage');
    if (s.stage_name && ![...stStageEl.options].some(o => o.value === s.stage_name)) {
        stStageEl.add(new Option(s.stage_name, s.stage_name));
    }
    stStageEl.value = s.stage_name || '';
    activeStudentCardStage = stStageEl.value;
    renderStudentCardStagePills();

    const stSecEl = document.getElementById('stSection');
    if (s.section_name && ![...stSecEl.options].some(o => o.value === s.section_name)) {
        stSecEl.add(new Option('شعبة ' + s.section_name, s.section_name));
    }
    stSecEl.value = s.section_name || 'أ';

    document.getElementById('stGender').value = s.gender || 'ذكر';
    document.getElementById('stAge').value = s.age || '';
    document.getElementById('stHealth').value = s.health_status || 'سليم';
    document.getElementById('stFamily').value = s.family_status || 'الأبوان معاً';
    document.getElementById('stEcon').value = s.economic_level || 'متوسط';
    document.getElementById('stJob').value = s.parents_job || 'كسبة';
    document.getElementById('stPhone').value = s.parent_phone || '';
    document.getElementById('stAddress').value = s.address || '';
    document.getElementById('stPresentDays').value = s.present_days || 0;
    document.getElementById('stAbsentDays').value = s.absent_days || 0;
    document.getElementById('stNotes').value = s.notes || '';
    document.getElementById('stPhotoPreview').src = s.student_photo || defaultPhotoSVG;

    updateStudentResultHeader();

    const { data: grades } = await db.from('student_grades').select('*').eq('student_id', s.id);
    const stageGrades = (grades || []).filter(g => !g.stage_name || normalizeArabic(g.stage_name) === normalizeArabic(activeStudentCardStage));
    renderStudentGradesGrid(stageGrades);
    showAlert('تم استدعاء البطاقة المدرسية للطالب (' + s.full_name + ') بنجاح');
}

function renderStudentGradesGrid(existingGrades = []) {
    const tbody = document.getElementById('studentSubjectsGradesBody');
    tbody.innerHTML = cachedSubjects.map(sub => {
        const g = existingGrades.find(item => item.subject_name === sub.subject_name) || {};
        return '<tr data-subject="' + sub.subject_name + '">' +
            '<td style="font-weight:bold; background:#f8fafc;">' + sub.subject_name + '</td>' +
            '<td><input type="text" inputmode="decimal" class="grade-input-cell g-m1t1" value="' + (g.m1_t1 || '') + '" oninput="recalcStudentRow(this)"></td>' +
            '<td><input type="text" inputmode="decimal" class="grade-input-cell g-m2t1" value="' + (g.m2_t1 || '') + '" oninput="recalcStudentRow(this)"></td>' +
            '<td class="g-t1avg" style="font-weight:bold;">' + (g.t1_avg || '-') + '</td>' +
            '<td><input type="text" inputmode="decimal" class="grade-input-cell g-mid" value="' + (g.mid_year || '') + '" oninput="recalcStudentRow(this)"></td>' +
            '<td><input type="text" inputmode="decimal" class="grade-input-cell g-m1t2" value="' + (g.m1_t2 || '') + '" oninput="recalcStudentRow(this)"></td>' +
            '<td><input type="text" inputmode="decimal" class="grade-input-cell g-m2t2" value="' + (g.m2_t2 || '') + '" oninput="recalcStudentRow(this)"></td>' +
            '<td class="g-t2avg" style="font-weight:bold;">' + (g.t2_avg || '-') + '</td>' +
            '<td class="g-effort" style="background:#e0f2fe; font-weight:bold; color:#0369a1;">' + (g.annual_effort || '-') + '</td>' +
            '<td><input type="text" inputmode="decimal" class="grade-input-cell g-final" value="' + (g.final_exam || '') + '" oninput="recalcStudentRow(this)"></td>' +
            '<td class="g-fingrade" style="background:#dcfce7; font-weight:bold; color:#15803d;">' + (g.final_grade || '-') + '</td>' +
        '</tr>';
    }).join('');
    recalcStudentTotal();
}

function recalcStudentRow(el) {
    el.value = toEnglishDigits(el.value);
    const tr = el.closest('tr');
    const m1t1 = parseFloat(tr.querySelector('.g-m1t1').value) || 0;
    const m2t1 = parseFloat(tr.querySelector('.g-m2t1').value) || 0;
    const mid = parseFloat(tr.querySelector('.g-mid').value) || 0;
    const m1t2 = parseFloat(tr.querySelector('.g-m1t2').value) || 0;
    const m2t2 = parseFloat(tr.querySelector('.g-m2t2').value) || 0;
    const fin = parseFloat(tr.querySelector('.g-final').value) || 0;

    const hasVal = tr.querySelector('.g-m1t1').value !== '' || tr.querySelector('.g-mid').value !== '' || tr.querySelector('.g-m1t2').value !== '';
    if (!hasVal) return;

    const t1 = ((m1t1 + m2t1) / 2).toFixed(1);
    const t2 = ((m1t2 + m2t2) / 2).toFixed(1);
    const effort = ((parseFloat(t1) + mid + parseFloat(t2)) / 3).toFixed(1);
    const finGrade = fin > 0 ? Math.round((parseFloat(effort) + fin) / 2) : 0;

    tr.querySelector('.g-t1avg').innerText = t1;
    tr.querySelector('.g-t2avg').innerText = t2;
    tr.querySelector('.g-effort').innerText = effort;
    tr.querySelector('.g-fingrade').innerText = finGrade > 0 ? finGrade : '-';
    recalcStudentTotal();
}

function recalcStudentTotal() {
    let total = 0, count = 0;
    document.querySelectorAll('#studentSubjectsGradesBody tr').forEach(tr => {
        const fg = parseFloat(tr.querySelector('.g-fingrade').innerText);
        const ef = parseFloat(tr.querySelector('.g-effort').innerText);
        const val = !isNaN(fg) ? fg : (!isNaN(ef) ? ef : NaN);
        if (!isNaN(val) && val > 0) { total += val; count++; }
    });
    const avg = count > 0 ? (total / count).toFixed(2) : 0;
    document.getElementById('stFinalAvgBadge').innerText = 'المجموع: ' + total.toFixed(1) + ' | المعدل: ' + avg + '%';
}

async function saveStudentAndGrades() {
    if (!db) return showAlert('جاري الاتصال بقاعدة البيانات...', true);
    const full_name = document.getElementById('stName').value.trim();
    if (!full_name) return showAlert('يرجى كتابة اسم الطالب أولاً!', true);

    const btn = document.getElementById('btnSaveStudent');
    btn.disabled = true; btn.innerText = 'جاري الحفظ... ⏳';

    const editId = document.getElementById('editingStudentId').value;
    const photoUrl = await uploadPhoto('fileStPhoto');
    const targetStage = activeStudentCardStage || document.getElementById('stStage').value;

    const payload = {
        full_name,
        stage_name: document.getElementById('stStage').value,
        section_name: document.getElementById('stSection').value,
        gender: document.getElementById('stGender').value,
        age: parseInt(toEnglishDigits(document.getElementById('stAge').value)) || null,
        health_status: document.getElementById('stHealth').value,
        family_status: document.getElementById('stFamily').value,
        economic_level: document.getElementById('stEcon').value,
        parents_job: document.getElementById('stJob').value,
        parent_phone: document.getElementById('stPhone').value.trim(),
        address: document.getElementById('stAddress').value.trim(),
        present_days: parseInt(toEnglishDigits(document.getElementById('stPresentDays').value)) || 0,
        absent_days: parseInt(toEnglishDigits(document.getElementById('stAbsentDays').value)) || 0,
        notes: document.getElementById('stNotes').value.trim()
    };
    if (photoUrl) payload.student_photo = photoUrl;

    let studentId = editId;
    if (editId) {
        const { error } = await db.from('students').update(payload).eq('id', editId);
        if (error) { btn.disabled = false; btn.innerText = 'حفظ درجات المرحلة والبطاقة والانتقال للقيد التالي ⏭️'; return showAlert('خطأ: ' + error.message, true); }
    } else {
        const { data, error } = await db.from('students').insert([payload]).select().single();
        if (error) { btn.disabled = false; btn.innerText = 'حفظ درجات المرحلة والبطاقة والانتقال للقيد التالي ⏭️'; return showAlert('خطأ: ' + error.message, true); }
        studentId = data.id;
    }

    await db.from('student_grades').delete().eq('student_id', studentId).eq('stage_name', targetStage);

    const gradesToInsert = [];
    document.querySelectorAll('#studentSubjectsGradesBody tr').forEach(tr => {
        const sub = tr.dataset.subject;
        const m1_t1 = parseFloat(tr.querySelector('.g-m1t1').value) || 0;
        const m2_t1 = parseFloat(tr.querySelector('.g-m2t1').value) || 0;
        const mid_year = parseFloat(tr.querySelector('.g-mid').value) || 0;
        const m1_t2 = parseFloat(tr.querySelector('.g-m1t2').value) || 0;
        const m2_t2 = parseFloat(tr.querySelector('.g-m2t2').value) || 0;
        const final_exam = parseFloat(tr.querySelector('.g-final').value) || 0;

        if (m1_t1 > 0 || m2_t1 > 0 || mid_year > 0 || m1_t2 > 0 || m2_t2 > 0 || final_exam > 0) {
            const t1_avg = parseFloat(((m1_t1 + m2_t1) / 2).toFixed(1));
            const t2_avg = parseFloat(((m1_t2 + m2_t2) / 2).toFixed(1));
            const annual_effort = parseFloat(((t1_avg + mid_year + t2_avg) / 3).toFixed(1));
            const final_grade = final_exam > 0 ? Math.round((annual_effort + final_exam) / 2) : 0;
            gradesToInsert.push({ student_id: studentId, stage_name: targetStage, subject_name: sub, m1_t1, m2_t1, t1_avg, mid_year, m1_t2, m2_t2, t2_avg, annual_effort, final_exam, final_grade });
        }
    });

    if (gradesToInsert.length > 0) await db.from('student_grades').insert(gradesToInsert);

    btn.disabled = false;
    btn.innerText = 'حفظ درجات المرحلة والبطاقة والانتقال للقيد التالي ⏭️';
    await renderTopStatsBanner();
    resetStudentForm();
    showAlert('✅ تم حفظ البطاقة ودرجات مرحلة (' + targetStage + ') بنجاح! جاهز للقيد التالي');
}

// =========================================================================
// الواجهة 2: إدارة الشُعب والمراحل والمواد الدراسية (تحديد متعدد + ربط الشُعب بالمرحلة)
// =========================================================================

async function loadSectionsDashboard() {
    if (!db) return;
    await syncAllLookups();
    const [stRes, grRes] = await Promise.all([
        db.from('students').select('*').order('full_name'),
        db.from('student_grades').select('*')
    ]);

    const studentsList = stRes.data || [];
    const gradesList = grRes.data || [];

    if (selectedFilterStages.length === 0 && cachedStages.length > 0) {
        selectedFilterStages = [currentStage];
    }
    if (selectedFilterSections.length === 0 && cachedSections.length > 0) {
        selectedFilterSections = cachedSections.map(s => s.section_name);
    }

    await renderTopStatsBanner(studentsList);

    // 1. بناء مربعات اختيار المراحل المتعددة
    const stagesBox = document.getElementById('secTabStagesMultiBox');
    if (stagesBox) {
        stagesBox.innerHTML = cachedStages.map(st => {
            const cnt = studentsList.filter(s => normalizeArabic(s.stage_name) === normalizeArabic(st.stage_name)).length;
            const isChecked = selectedFilterStages.includes(st.stage_name);
            return '<label class="check-chip ' + (isChecked ? 'checked' : '') + '">' +
                '<input type="checkbox" value="' + st.stage_name + '" ' + (isChecked ? 'checked' : '') + ' onchange="toggleFilterStage(\'' + st.stage_name + '\')">' +
                '<span>' + st.stage_name + ' (' + cnt + ')</span>' +
            '</label>';
        }).join('');
    }

    // 2. بناء مربعات اختيار الشُعب المرتبطة بالمراحل المختارة (تُظهر عدد طلاب المرحلة المختارة داخل كل شعبة)
    const studentsInSelectedStages = studentsList.filter(s =>
        selectedFilterStages.some(stName => normalizeArabic(s.stage_name) === normalizeArabic(stName))
    );

    const sectionsBox = document.getElementById('secTabSectionsMultiBox');
    if (sectionsBox) {
        sectionsBox.innerHTML = cachedSections.map(sec => {
            const cntInSec = studentsInSelectedStages.filter(s => (s.section_name || 'أ').trim() === sec.section_name).length;
            const isChecked = selectedFilterSections.includes(sec.section_name);
            return '<label class="check-chip ' + (isChecked ? 'checked' : '') + '">' +
                '<input type="checkbox" value="' + sec.section_name + '" ' + (isChecked ? 'checked' : '') + ' onchange="toggleFilterSection(\'' + sec.section_name + '\')">' +
                '<span>شعبة ' + sec.section_name + ' (' + cntInSec + ')</span>' +
            '</label>';
        }).join('');
    }

    renderMultiFilterSectionTable(studentsInSelectedStages, gradesList);
}

async function toggleFilterStage(stageName) {
    if (selectedFilterStages.includes(stageName)) {
        selectedFilterStages = selectedFilterStages.filter(s => s !== stageName);
    } else {
        selectedFilterStages.push(stageName);
    }
    await loadSectionsDashboard();
}

async function selectAllFilterStages() {
    selectedFilterStages = cachedStages.map(s => s.stage_name);
    await loadSectionsDashboard();
}

async function clearFilterStages() {
    selectedFilterStages = [];
    await loadSectionsDashboard();
}

async function toggleFilterSection(secName) {
    if (selectedFilterSections.includes(secName)) {
        selectedFilterSections = selectedFilterSections.filter(s => s !== secName);
    } else {
        selectedFilterSections.push(secName);
    }
    await loadSectionsDashboard();
}

async function selectAllFilterSections() {
    selectedFilterSections = cachedSections.map(s => s.section_name);
    await loadSectionsDashboard();
}

async function clearFilterSections() {
    selectedFilterSections = [];
    await loadSectionsDashboard();
}

function renderMultiFilterSectionTable(studentsInStages, gradesList) {
    const filteredStudents = studentsInStages.filter(s =>
        selectedFilterSections.includes((s.section_name || 'أ').trim())
    );

    const stageTitle = selectedFilterStages.length === 0
        ? 'لم يتم اختيار مرحلة'
        : (selectedFilterStages.length === cachedStages.length ? 'جميع المراحل' : selectedFilterStages.join(' + '));

    const secTitle = selectedFilterSections.length === 0
        ? 'لم يتم اختيار شعبة'
        : (selectedFilterSections.length === cachedSections.length ? 'كل الشُعب' : 'شُعب (' + selectedFilterSections.join('، ') + ')');

    document.getElementById('sectionSheetTitle').innerText = '📋 ' + stageTitle + ' — ' + secTitle;
    document.getElementById('sectionStudentCountBadge').innerText = 'العدد: ' + filteredStudents.length;

    let levelsCount = { imtiyaz: 0, jayyidJiddan: 0, jayyid: 0, mutawassit: 0, maqbool: 0, weak: 0, ungraded: 0 };
    let totalAvgSum = 0, gradedStudentsCount = 0;

    const evaluatedRows = filteredStudents.map(st => {
        let sum = 0, count = 0, hasFail = false;
        const scoresMap = {};

        cachedSubjects.forEach(sub => {
            const rec = gradesList.find(g => g.student_id === st.id && g.subject_name === sub.subject_name && (!g.stage_name || normalizeArabic(g.stage_name) === normalizeArabic(st.stage_name)));
            const val = rec ? (rec.final_grade > 0 ? parseFloat(rec.final_grade) : parseFloat(rec.annual_effort)) : NaN;
            if (!isNaN(val) && val > 0) {
                scoresMap[sub.subject_name] = val;
                sum += val;
                count++;
                if (val < gradeRules.passMin) hasFail = true;
            } else {
                scoresMap[sub.subject_name] = '-';
            }
        });

        const avg = count > 0 ? parseFloat((sum / count).toFixed(2)) : 0;
        let levelHtml = '<span style="color:#64748b;">غير مرصود</span>';

        if (count === 0) {
            levelsCount.ungraded++;
        } else {
            totalAvgSum += avg;
            gradedStudentsCount++;
            if (hasFail) {
                levelsCount.weak++;
                levelHtml = '<span style="background:#fee2e2; color:#dc2626; padding:2px 7px; border-radius:6px; font-weight:bold;">متعثر / مكمل</span>';
            } else if (avg >= gradeRules.imtiyaz) {
                levelsCount.imtiyaz++;
                levelHtml = '<span style="background:#fef08a; color:#854d0e; padding:2px 7px; border-radius:6px; font-weight:bold;">🌟 امتياز</span>';
            } else if (avg >= gradeRules.jayyidJiddan) {
                levelsCount.jayyidJiddan++;
                levelHtml = '<span style="background:#dcfce7; color:#166534; padding:2px 7px; border-radius:6px; font-weight:bold;">🏅 جيد جداً</span>';
            } else if (avg >= gradeRules.jayyid) {
                levelsCount.jayyid++;
                levelHtml = '<span style="background:#dbeafe; color:#1e40af; padding:2px 7px; border-radius:6px; font-weight:bold;">👍 جيد</span>';
            } else if (avg >= gradeRules.mutawassit) {
                levelsCount.mutawassit++;
                levelHtml = '<span style="background:#e0f2fe; color:#0369a1; padding:2px 7px; border-radius:6px; font-weight:bold;">✅ متوسط</span>';
            } else {
                levelsCount.maqbool++;
                levelHtml = '<span style="background:#f1f5f9; color:#334155; padding:2px 7px; border-radius:6px; font-weight:bold;">✔️ مقبول</span>';
            }
        }

        return { st, scoresMap, sum, avg, count, levelHtml };
    });

    const overallAvg = gradedStudentsCount > 0 ? (totalAvgSum / gradedStudentsCount).toFixed(1) + '%' : '-';
    const summaryBar = document.getElementById('sectionLevelsSummaryBar');
    if (summaryBar) {
        summaryBar.innerHTML =
            '<span style="color:#1e3a8a; font-weight:bold;">📊 مستويات الطلبة:</span>' +
            '<span>🌟 امتياز: <b>' + levelsCount.imtiyaz + '</b></span>' +
            '<span>🏅 جيد جداً: <b>' + levelsCount.jayyidJiddan + '</b></span>' +
            '<span>👍 جيد: <b>' + levelsCount.jayyid + '</b></span>' +
            '<span>✅ متوسط: <b>' + levelsCount.mutawassit + '</b></span>' +
            '<span>✔️ مقبول: <b>' + levelsCount.maqbool + '</b></span>' +
            '<span style="color:#dc2626;">⚠️ متعثر/مكمل: <b>' + levelsCount.weak + '</b></span>' +
            '<span style="margin-right:auto; background:#e0f2fe; color:#0369a1; padding:2px 8px; border-radius:6px;">📈 المعدل العام: <b>' + overallAvg + '</b></span>';
    }

    const wrap = document.getElementById('sectionExcelTableWrap');
    let html = '<table><thead><tr><th>ت</th><th>اسم الطالب الكامل</th><th>المرحلة</th><th>الشعبة</th>';

    cachedSubjects.forEach(sub => {
        html += '<th>' + sub.subject_name + '</th>';
    });
    html += '<th style="background:#0369a1;">المجموع</th><th style="background:#15803d;">المعدل</th><th style="background:#0f172a;">المستوى</th></tr></thead><tbody>';

    if (evaluatedRows.length === 0) {
        html += '<tr><td colspan="' + (cachedSubjects.length + 7) + '" style="padding:20px; color:#64748b;">لا يوجد طلاب مطابقون للمراحل والشُعب المحددة حالياً.</td></tr>';
    } else {
        evaluatedRows.forEach((row, idx) => {
            const st = row.st;
            html += '<tr>' +
                '<td>' + (idx + 1) + '</td>' +
                '<td style="font-weight:bold; text-align:right; color:#2563eb; cursor:pointer;" onclick="switchTab(\'students\'); loadStudentToForm(' + st.id + ');">' + st.full_name + '</td>' +
                '<td>' + (st.stage_name || '-') + '</td>' +
                '<td>شعبة ' + (st.section_name || 'أ') + '</td>';

            cachedSubjects.forEach(sub => {
                const val = row.scoresMap[sub.subject_name];
                const isFail = val !== '-' && val < gradeRules.passMin;
                html += '<td style="font-weight:bold;' + (isFail ? ' background:#fee2e2; color:#dc2626;' : '') + '">' + val + '</td>';
            });

            html += '<td style="background:#e0f2fe; font-weight:bold; color:#0369a1;">' + (row.sum > 0 ? row.sum.toFixed(1) : '-') + '</td>' +
                    '<td style="background:#dcfce7; font-weight:bold; color:#15803d;">' + (row.count > 0 ? row.avg + '%' : '-') + '</td>' +
                    '<td>' + row.levelHtml + '</td></tr>';
        });
    }

    html += '</tbody></table>';
    wrap.innerHTML = html;
}

async function addNewStage() {
    if (!db) return;
    const input = document.getElementById('newStageInput');
    const name = input.value.trim();
    if (!name) return showAlert('اكتب اسم المرحلة أولاً!', true);
    const { error } = await db.from('stages').insert([{ stage_name: name }]);
    if (error) return showAlert('تنبيه: المرحلة موجودة مسبقاً أو حدث خطأ', true);
    input.value = '';
    selectedFilterStages = [name];
    showAlert('✅ تمت إضافة مرحلة (' + name + ') بنجاح');
    await loadSectionsDashboard();
}

async function deleteSelectedStageFromCombo() {
    if (!db) return;
    const stName = document.getElementById('secTabStageCombo').value;
    const found = cachedStages.find(s => s.stage_name === stName);
    if (!found || !found.id) return showAlert('لا يمكن حذف هذه المرحلة الافتراضية', true);
    if (!confirm('هل تريد حذف مرحلة (' + stName + ') من القائمة؟')) return;
    await db.from('stages').delete().eq('id', found.id);
    selectedFilterStages = selectedFilterStages.filter(s => s !== stName);
    showAlert('تم حذف مرحلة (' + stName + ')');
    await loadSectionsDashboard();
}

async function addNewSection() {
    if (!db) return;
    const input = document.getElementById('newSectionInput');
    const name = input.value.trim();
    if (!name) return showAlert('اكتب اسم الشعبة أولاً!', true);
    const { error } = await db.from('sections').insert([{ section_name: name }]);
    if (error) return showAlert('تنبيه: الشعبة موجودة مسبقاً أو حدث خطأ', true);
    input.value = '';
    if (!selectedFilterSections.includes(name)) selectedFilterSections.push(name);
    showAlert('✅ تمت إضافة شعبة (' + name + ') بنجاح');
    await loadSectionsDashboard();
}

async function deleteSelectedSectionFromCombo() {
    if (!db) return;
    const secName = document.getElementById('secTabSectionCombo').value;
    const found = cachedSections.find(s => s.section_name === secName);
    if (!found || !found.id) return showAlert('لا يمكن حذف هذه الشعبة الافتراضية', true);
    if (!confirm('هل تريد حذف شعبة (' + secName + ') من القائمة؟')) return;
    await db.from('sections').delete().eq('id', found.id);
    selectedFilterSections = selectedFilterSections.filter(s => s !== secName);
    showAlert('تم حذف شعبة (' + secName + ')');
    await loadSectionsDashboard();
}

async function addNewSubject() {
    if (!db) return;
    const input = document.getElementById('newSubjectNameInput');
    const name = input.value.trim();
    if (!name) return showAlert('اكتب اسم المادة أولاً!', true);
    await db.from('subjects').insert([{ subject_name: name }]);
    input.value = '';
    showAlert('✅ تمت إضافة مادة (' + name + ') إلى المنهاج بنجاح');
    await loadSectionsDashboard();
}

async function deleteSelectedSubjectFromCombo() {
    if (!db) return;
    const subName = document.getElementById('secTabSubjectCombo').value;
    const found = cachedSubjects.find(s => s.subject_name === subName);
    if (!found || !found.id) return showAlert('لا يمكن حذف هذه المادة', true);
    if (!confirm('هل تريد حذف مادة (' + subName + ') من الجدول؟')) return;
    await db.from('subjects').delete().eq('id', found.id);
    showAlert('تم حذف مادة (' + subName + ') من الجدول');
    await loadSectionsDashboard();
}
// =========================================================================
// الواجهة 3: المدرسين والملاك + تعدد المراحل والشُعب + عرض وجرد الحصص
// =========================================================================

function renderTeacherCheckboxes(selectedStages = [], selectedSections = []) {
    const stWrap = document.getElementById('tcStagesCheckboxes');
    if (stWrap) {
        stWrap.innerHTML = cachedStages.map(st => {
            const checked = selectedStages.includes(st.stage_name) ? 'checked' : '';
            return '<label style="display:inline-flex; align-items:center; gap:4px; background:#fff; border:1px solid #cbd5e1; padding:4px 8px; border-radius:6px; margin:0; cursor:pointer; font-size:13px;">' +
                '<input type="checkbox" class="tc-stage-chk" value="' + st.stage_name + '" ' + checked + ' style="width:auto; margin:0;"> ' + st.stage_name +
            '</label>';
        }).join('');
    }

    const secWrap = document.getElementById('tcSectionsCheckboxes');
    if (secWrap) {
        secWrap.innerHTML = cachedSections.map(sec => {
            const checked = selectedSections.includes(sec.section_name) ? 'checked' : '';
            return '<label style="display:inline-flex; align-items:center; gap:4px; background:#fff; border:1px solid #cbd5e1; padding:4px 8px; border-radius:6px; margin:0; cursor:pointer; font-size:13px;">' +
                '<input type="checkbox" class="tc-sec-chk" value="' + sec.section_name + '" ' + checked + ' style="width:auto; margin:0;"> شعبة ' + sec.section_name +
            '</label>';
        }).join('');
    }
}

function resetTeacherForm() {
    document.getElementById('editingTeacherId').value = '';
    document.getElementById('teacherFormHeader').innerText = '➕ إضافة أستاذ / مدرس جديد';
    document.getElementById('btnSaveTeacher').innerText = 'حفظ بيانات الأستاذ ⏭️';
    ['tcName', 'tcSpec', 'tcSubject', 'tcLessons', 'tcAddress', 'tcUser', 'tcPass', 'fileTcPhoto'].forEach(id => document.getElementById(id).value = '');
    renderTeacherCheckboxes([], []);
    document.getElementById('tcName').focus();
}

async function saveTeacher() {
    if (!db) return;
    const full_name = document.getElementById('tcName').value.trim();
    if (!full_name) return showAlert('يرجى كتابة اسم الأستاذ!', true);

    const btn = document.getElementById('btnSaveTeacher');
    const editId = document.getElementById('editingTeacherId').value;
    btn.disabled = true; btn.innerText = 'جاري الحفظ... ⏳';

    const chosenStages = [...document.querySelectorAll('.tc-stage-chk:checked')].map(c => c.value);
    const chosenSections = [...document.querySelectorAll('.tc-sec-chk:checked')].map(c => c.value);

    const photoUrl = await uploadPhoto('fileTcPhoto');
    const payload = {
        full_name,
        specialization: document.getElementById('tcSpec').value.trim(),
        assigned_subject: document.getElementById('tcSubject').value.trim(),
        weekly_lessons: parseInt(toEnglishDigits(document.getElementById('tcLessons').value)) || 0,
        assigned_stage: chosenStages.join('، ') || (cachedStages[0]?.stage_name || ''),
        assigned_section: chosenSections.join('، ') || 'أ',
        degree: document.getElementById('tcDegree').value,
        marital_status: document.getElementById('tcMarital').value,
        address: document.getElementById('tcAddress').value.trim(),
        username: document.getElementById('tcUser').value.trim(),
        password: document.getElementById('tcPass').value.trim()
    };
    if (photoUrl) payload.teacher_photo = photoUrl;

    if (editId) {
        await db.from('teachers').update(payload).eq('id', editId);
    } else {
        await db.from('teachers').insert([payload]);
    }

    btn.disabled = false;
    resetTeacherForm();
    showAlert(editId ? '✅ تم تحديث بيانات الأستاذ بنجاح!' : '✅ تم حفظ بيانات الأستاذ بنجاح!');
    loadTeachersList();
}

async function loadTeachersList() {
    if (!db) return;
    await syncAllLookups();
    const { data } = await db.from('teachers').select('*').order('id', { ascending: false });
    cachedTeachers = data || [];
    renderTeachersCards(cachedTeachers);
    if (document.getElementById('lessonsScheduleTableWrap').style.display !== 'none') {
        renderLessonsScheduleTable();
    }
}

function filterTeachersLive() {
    const q = normalizeArabic(document.getElementById('searchTeacherInput').value);
    if (!q) return renderTeachersCards(cachedTeachers);
    const filtered = cachedTeachers.filter(t =>
        normalizeArabic(t.full_name).includes(q) ||
        normalizeArabic(t.assigned_subject).includes(q) ||
        normalizeArabic(t.specialization).includes(q)
    );
    renderTeachersCards(filtered);
}

function editTeacher(id) {
    const t = cachedTeachers.find(item => item.id === id);
    if (!t) return;
    document.getElementById('editingTeacherId').value = t.id;
    document.getElementById('teacherFormHeader').innerText = '✏️ تعديل: ' + t.full_name;
    document.getElementById('btnSaveTeacher').innerText = 'حفظ التعديلات ✅';
    document.getElementById('tcName').value = t.full_name || '';
    document.getElementById('tcSpec').value = t.specialization || '';
    document.getElementById('tcSubject').value = t.assigned_subject || '';
    document.getElementById('tcLessons').value = t.weekly_lessons || '';
    document.getElementById('tcDegree').value = t.degree || 'بكالوريوس';
    document.getElementById('tcMarital').value = t.marital_status || 'متزوج';
    document.getElementById('tcAddress').value = t.address || '';
    document.getElementById('tcUser').value = t.username || '';
    document.getElementById('tcPass').value = t.password || '';

    const stagesArr = (t.assigned_stage || '').split(/[،,]/).map(s => s.trim()).filter(Boolean);
    const secsArr = (t.assigned_section || '').split(/[،,]/).map(s => s.trim()).filter(Boolean);
    renderTeacherCheckboxes(stagesArr, secsArr);

    document.getElementById('teacherFormContainer').scrollIntoView({ behavior: 'smooth' });
}

async function deleteTeacher(id, name) {
    if (!db || !confirm('هل تريد حذف قيد الأستاذ (' + name + ')؟')) return;
    await db.from('teachers').delete().eq('id', id);
    showAlert('تم حذف قيد الأستاذ');
    loadTeachersList();
}

function renderTeachersCards(list) {
    const grid = document.getElementById('printableStaffList');
    if (!list || list.length === 0) {
        grid.innerHTML = '<p style="color:#64748b;">لا يوجد مدرسون مسجلون حالياً.</p>';
        return;
    }

    grid.innerHTML = list.map(t =>
        '<div class="teacher-card">' +
            '<div class="teacher-card-top">' +
                '<div style="flex:1;">' +
                    '<h4 style="margin:0 0 6px 0; font-size:17px; color:#0f172a;">👨‍🏫 ' + t.full_name + '</h4>' +
                    '<span style="font-size:13px; color:#2563eb; font-weight:bold;">' + (t.degree || '') + '</span>' +
                '</div>' +
                '<img src="' + (t.teacher_photo || defaultPhotoSVG) + '" class="teacher-avatar-left" alt="صورة الأستاذ">' +
            '</div>' +
            '<div style="margin-top:8px; border-top:1px solid #e2e8f0; padding-top:6px; font-size:14px; line-height:1.6;">' +
                '<div><b>🎓 الاختصاص:</b> ' + (t.specialization || '-') + '</div>' +
                '<div><b>📚 المادة:</b> ' + (t.assigned_subject || '-') + '</div>' +
                '<div><b>⏱️ عدد الحصص:</b> ' + (t.weekly_lessons || 0) + ' حصة</div>' +
                '<div><b>🏫 المراحل:</b> ' + (t.assigned_stage || '-') + '</div>' +
                '<div><b>🏛️ الشُعب:</b> ' + (t.assigned_section || 'أ') + '</div>' +
                '<div><b>🏠 السكن والهاتف:</b> ' + (t.address || '-') + '</div>' +
                '<div class="no-print" style="color:#16a34a; font-size:13px;"><b>🔑 اليوزر:</b> ' + (t.username || '-') + ' | <b>الباسورد:</b> ' + (t.password || '-') + '</div>' +
            '</div>' +
            '<div class="no-print" style="display:flex; gap:6px; margin-top:8px; border-top:1px dashed #cbd5e1; padding-top:6px;">' +
                '<button type="button" class="btn-sm" style="flex:1; background:#2563eb;" onclick="editTeacher(' + t.id + ')">✏️ تعديل</button>' +
                '<button type="button" class="btn-sm" style="background:#dc2626;" onclick="deleteTeacher(' + t.id + ', \'' + t.full_name + '\')">🗑️ حذف</button>' +
            '</div>' +
        '</div>'
    ).join('');
}

function showTeachersCardsView() {
    document.getElementById('teachersLeftTitle').innerText = '👨‍🏫 كادر المدرسين والملاك';
    document.getElementById('lessonsInventoryToolbar').style.display = 'none';
    document.getElementById('lessonsScheduleTableWrap').style.display = 'none';
    document.getElementById('printableStaffList').style.display = 'grid';
}

function showLessonsScheduleView() {
    document.getElementById('teachersLeftTitle').innerText = '📊 جدول توزيع الحصص وجرد الملاك';
    document.getElementById('printableStaffList').style.display = 'none';
    document.getElementById('lessonsInventoryToolbar').style.display = 'flex';
    document.getElementById('lessonsScheduleTableWrap').style.display = 'block';
    renderLessonsScheduleTable();
}

function renderLessonsScheduleTable() {
    const mode = document.getElementById('inventoryModeSelect').value;
    const wrap = document.getElementById('lessonsScheduleTableWrap');

    if (mode === 'BY_STAGE') {
        let html = '<table><thead><tr><th>المرحلة الدراسية</th><th>المادة الدراسية</th><th>اسم المدرس / الأستاذ المكلف</th><th>الشُعب المكلف بها</th><th>عدد الحصص</th></tr></thead><tbody>';
        cachedStages.forEach(st => {
            cachedSubjects.forEach((sub, sIdx) => {
                const matchedTeachers = cachedTeachers.filter(t => {
                    const stMatch = normalizeArabic(t.assigned_stage).includes(normalizeArabic(st.stage_name));
                    const subMatch = normalizeArabic(t.assigned_subject).includes(normalizeArabic(sub.subject_name)) || normalizeArabic(sub.subject_name).includes(normalizeArabic(t.assigned_subject));
                    return stMatch && subMatch && t.assigned_subject;
                });
                const names = matchedTeachers.length > 0 ? matchedTeachers.map(m => '👨‍🏫 ' + m.full_name).join('<br>') : '<span style="color:#dc2626;">⚠️ شاغر (لم يُعيّن مدرس)</span>';
                const secs = matchedTeachers.length > 0 ? matchedTeachers.map(m => m.assigned_section || '-').join(' | ') : '-';
                const lessons = matchedTeachers.length > 0 ? matchedTeachers.reduce((a, b) => a + (parseInt(b.weekly_lessons) || 0), 0) : 0;

                html += '<tr>' +
                    (sIdx === 0 ? '<td rowspan="' + cachedSubjects.length + '" style="font-weight:bold; background:#eff6ff; color:#1e3a8a; font-size:15px;">مرحلة ' + st.stage_name + '</td>' : '') +
                    '<td style="font-weight:bold;">' + sub.subject_name + '</td>' +
                    '<td style="text-align:right; font-weight:bold;">' + names + '</td>' +
                    '<td>' + secs + '</td>' +
                    '<td style="font-weight:bold; color:#0369a1;">' + lessons + '</td>' +
                '</tr>';
            });
        });
        html += '</tbody></table>';
        wrap.innerHTML = html;
    } else if (mode === 'BY_TEACHER') {
        let totalAllLessons = 0;
        let html = '<table><thead><tr><th>ت</th><th>اسم الأستاذ الكامل</th><th>الاختصاص</th><th>المادة</th><th>المراحل</th><th>الشُعب</th><th>عدد الحصص</th></tr></thead><tbody>';
        cachedTeachers.forEach((t, i) => {
            const l = parseInt(t.weekly_lessons) || 0;
            totalAllLessons += l;
            html += '<tr><td>' + (i + 1) + '</td><td style="font-weight:bold; text-align:right;">' + t.full_name + '</td><td>' + (t.specialization || '-') + '</td><td style="font-weight:bold;">' + (t.assigned_subject || '-') + '</td><td>' + (t.assigned_stage || '-') + '</td><td>' + (t.assigned_section || '-') + '</td><td style="background:#dcfce7; font-weight:bold; color:#15803d;">' + l + '</td></tr>';
        });
        html += '<tr style="background:#0f172a; color:#fff; font-weight:bold;"><td colspan="6">المجموع الكلي للحصص الأسبوعية للملاك</td><td>' + totalAllLessons + ' حصة</td></tr></tbody></table>';
        wrap.innerHTML = html;
    } else {
        let html = '<table><thead><tr><th>المادة الدراسية</th><th>الأساتذة المكلفون بتدريسها</th><th>المراحل المشمولة</th><th>مجموع حصص المادة</th></tr></thead><tbody>';
        cachedSubjects.forEach(sub => {
            const list = cachedTeachers.filter(t => t.assigned_subject && (normalizeArabic(t.assigned_subject).includes(normalizeArabic(sub.subject_name)) || normalizeArabic(sub.subject_name).includes(normalizeArabic(t.assigned_subject))));
            const tNames = list.length > 0 ? list.map(t => '👨‍🏫 ' + t.full_name + ' (' + (t.weekly_lessons || 0) + ' حصة)').join('<br>') : '<span style="color:#64748b;">لا يوجد</span>';
            const stList = list.length > 0 ? [...new Set(list.map(t => t.assigned_stage))].join(' | ') : '-';
            const sumL = list.reduce((a, b) => a + (parseInt(b.weekly_lessons) || 0), 0);
            html += '<tr><td style="font-weight:bold; background:#f8fafc;">' + sub.subject_name + '</td><td style="text-align:right;">' + tNames + '</td><td>' + stList + '</td><td style="font-weight:bold; color:#1e40af;">' + sumL + '</td></tr>';
        });
        html += '</tbody></table>';
        wrap.innerHTML = html;
    }
}

// =========================================================================
// الواجهة 4: نافذة المواد
// =========================================================================

async function initSubjectsTab() {
    if (!db) return;
    await syncAllLookups();
}

async function addSubjectFromSubTab() {
    if (!db) return;
    const input = document.getElementById('subTabNewSubjectInput');
    const name = input.value.trim();
    if (!name) return showAlert('اكتب اسم المادة أولاً!', true);

    await db.from('subjects').insert([{ subject_name: name }]);
    input.value = '';
    await syncAllLookups();
    document.getElementById('subTabSubjectSelect').value = name;
    showAlert('✅ تمت إضافة مادة (' + name + ') واختيارها');
    await renderSubjectBulkTable();
}

async function quickAddStudentFromSubTab() {
    if (!db) return;
    const input = document.getElementById('subTabQuickStudentName');
    const full_name = input.value.trim();
    if (!full_name) return showAlert('اكتب اسم الطالب الثلاثي أولاً!', true);

    const stageVal = document.getElementById('subTabStageSelect').value;
    const stage_name = stageVal === 'ALL_STAGES' ? (cachedStages[0]?.stage_name || 'الأول') : stageVal;
    const sectionVal = document.getElementById('subTabSectionSelect').value;
    const section_name = sectionVal === 'ALL' ? (cachedSections[0]?.section_name || 'أ') : sectionVal;

    const { error } = await db.from('students').insert([{ full_name, stage_name, section_name }]);
    if (error) return showAlert('خطأ: ' + error.message, true);

    input.value = '';
    await renderTopStatsBanner();
    showAlert('✅ تمت إضافة الطالب (' + full_name + ') إلى مرحلة (' + stage_name + ') — شعبة (' + section_name + ')');
    await renderSubjectBulkTable();
}

async function clearStudentSubjectGrade(studentId, studentName) {
    if (!db) return;
    const subjectName = document.getElementById('subTabSubjectSelect').value;
    if (!confirm('هل تريد مسح درجات الطالب (' + studentName + ') في مادة (' + subjectName + ')؟')) return;

    await db.from('student_grades').delete().eq('student_id', studentId).eq('subject_name', subjectName);
    showAlert('تم مسح درجات (' + studentName + ') في مادة (' + subjectName + ')');
    await renderSubjectBulkTable();
}

async function renderSubjectBulkTable() {
    if (!db) return;
    const subjectName = document.getElementById('subTabSubjectSelect').value;
    const stageVal = document.getElementById('subTabStageSelect').value;
    const sectionVal = document.getElementById('subTabSectionSelect').value;

    const stageTitleText = stageVal === 'ALL_STAGES' ? 'جميع المراحل الدراسية' : 'مرحلة (' + stageVal + ')';
    const secTitleText = sectionVal === 'ALL' ? 'جميع الشُعب' : 'شعبة (' + sectionVal + ')';
    document.getElementById('subjectSheetTitle').innerText = '📊 رصد درجات مادة (' + subjectName + ') — ' + stageTitleText + ' — ' + secTitleText;

    const [stRes, grRes] = await Promise.all([
        db.from('students').select('*').order('full_name'),
        db.from('student_grades').select('*').eq('subject_name', subjectName)
    ]);

    const students = (stRes.data || []).filter(s => {
        const matchStage = stageVal === 'ALL_STAGES' || normalizeArabic(s.stage_name) === normalizeArabic(stageVal);
        if (!matchStage) return false;
        if (sectionVal === 'ALL') return true;
        return (s.section_name || 'أ').trim() === sectionVal;
    });

    const gradesList = grRes.data || [];
    document.getElementById('subjectStudentsCountBadge').innerText = 'العدد: ' + students.length;

    const tbody = document.getElementById('subjectBulkGradesBody');
    if (students.length === 0) {
        tbody.innerHTML = '<tr><td colspan="15" style="padding:20px; color:#64748b;">لا يوجد طلاب مسجلون في ' + stageTitleText + ' — ' + secTitleText + ' حالياً.</td></tr>';
        return;
    }

    tbody.innerHTML = students.map((st, idx) => {
        const g = gradesList.find(item => item.student_id === st.id && (!item.stage_name || normalizeArabic(item.stage_name) === normalizeArabic(st.stage_name))) || {};
        return '<tr data-student-id="' + st.id + '" data-student-stage="' + (st.stage_name || '') + '">' +
            '<td>' + (idx + 1) + '</td>' +
            '<td style="font-weight:bold; text-align:right; background:#f8fafc;">' + st.full_name + '</td>' +
            '<td>' + (st.stage_name || '-') + '</td>' +
            '<td>شعبة ' + (st.section_name || 'أ') + '</td>' +
            '<td><input type="text" inputmode="decimal" class="grade-input-cell g-m1t1" value="' + (g.m1_t1 || '') + '" oninput="recalcStudentRow(this)"></td>' +
            '<td><input type="text" inputmode="decimal" class="grade-input-cell g-m2t1" value="' + (g.m2_t1 || '') + '" oninput="recalcStudentRow(this)"></td>' +
            '<td class="g-t1avg" style="font-weight:bold;">' + (g.t1_avg || '-') + '</td>' +
            '<td><input type="text" inputmode="decimal" class="grade-input-cell g-mid" value="' + (g.mid_year || '') + '" oninput="recalcStudentRow(this)"></td>' +
            '<td><input type="text" inputmode="decimal" class="grade-input-cell g-m1t2" value="' + (g.m1_t2 || '') + '" oninput="recalcStudentRow(this)"></td>' +
            '<td><input type="text" inputmode="decimal" class="grade-input-cell g-m2t2" value="' + (g.m2_t2 || '') + '" oninput="recalcStudentRow(this)"></td>' +
            '<td class="g-t2avg" style="font-weight:bold;">' + (g.t2_avg || '-') + '</td>' +
            '<td class="g-effort" style="background:#e0f2fe; font-weight:bold; color:#0369a1;">' + (g.annual_effort || '-') + '</td>' +
            '<td><input type="text" inputmode="decimal" class="grade-input-cell g-final" value="' + (g.final_exam || '') + '" oninput="recalcStudentRow(this)"></td>' +
            '<td class="g-fingrade" style="background:#dcfce7; font-weight:bold; color:#15803d;">' + (g.final_grade || '-') + '</td>' +
            '<td class="no-print"><button type="button" onclick="clearStudentSubjectGrade(' + st.id + ', \'' + st.full_name + '\')" title="مسح درجات الطالب في هذه المادة" style="background:#dc2626; color:#fff; border:none; border-radius:5px; padding:4px 8px; cursor:pointer; font-weight:bold;">🗑️</button></td>' +
        '</tr>';
    }).join('');
}

async function saveBulkSubjectGrades() {
    if (!db) return;
    const subjectName = document.getElementById('subTabSubjectSelect').value;
    const rows = document.querySelectorAll('#subjectBulkGradesBody tr[data-student-id]');
    if (rows.length === 0) return showAlert('لا يوجد طلاب في الجدول لحفظ درجاتهم!', true);

    const btn = document.getElementById('btnSaveBulkSubject');
    btn.disabled = true; btn.innerText = 'جاري حفظ الإضافات والتعديلات... ⏳';

    const studentIds = [];
    const gradesToInsert = [];

    rows.forEach(tr => {
        const studentId = parseInt(tr.dataset.studentId);
        const stStage = tr.dataset.studentStage || '';
        studentIds.push(studentId);

        const m1_t1 = parseFloat(tr.querySelector('.g-m1t1').value) || 0;
        const m2_t1 = parseFloat(tr.querySelector('.g-m2t1').value) || 0;
        const mid_year = parseFloat(tr.querySelector('.g-mid').value) || 0;
        const m1_t2 = parseFloat(tr.querySelector('.g-m1t2').value) || 0;
        const m2_t2 = parseFloat(tr.querySelector('.g-m2t2').value) || 0;
        const final_exam = parseFloat(tr.querySelector('.g-final').value) || 0;

        if (m1_t1 > 0 || m2_t1 > 0 || mid_year > 0 || m1_t2 > 0 || m2_t2 > 0 || final_exam > 0) {
            const t1_avg = parseFloat(((m1_t1 + m2_t1) / 2).toFixed(1));
            const t2_avg = parseFloat(((m1_t2 + m2_t2) / 2).toFixed(1));
            const annual_effort = parseFloat(((t1_avg + mid_year + t2_avg) / 3).toFixed(1));
            const final_grade = final_exam > 0 ? Math.round((annual_effort + final_exam) / 2) : 0;

            gradesToInsert.push({
                student_id: studentId,
                stage_name: stStage,
                subject_name: subjectName,
                m1_t1, m2_t1, t1_avg, mid_year, m1_t2, m2_t2, t2_avg,
                annual_effort, final_exam, final_grade
            });
        }
    });

    await db.from('student_grades').delete().eq('subject_name', subjectName).in('student_id', studentIds);
    if (gradesToInsert.length > 0) {
        const { error } = await db.from('student_grades').insert(gradesToInsert);
        if (error) {
            btn.disabled = false; btn.innerText = 'حفظ الإضافات والتعديلات لجميع الطلاب 💾';
            return showAlert('خطأ: ' + error.message, true);
        }
    }

    btn.disabled = false;
    btn.innerText = 'حفظ الإضافات والتعديلات لجميع الطلاب 💾';
    showAlert('✅ تم حفظ درجات مادة (' + subjectName + ') لجميع الطلاب بنجاح!');
}
// =========================================================================
// الواجهة 5: نافذة النتائج النهائية
// =========================================================================

async function initResultsTab() {
    if (!db) return;
    loadGradeRules();
    await syncAllLookups();
    await generateResultsReport();
}

function getAppreciationLabel(avg) {
    if (avg >= gradeRules.imtiyaz) return 'امتياز';
    if (avg >= gradeRules.jayyidJiddan) return 'جيد جداً';
    if (avg >= gradeRules.jayyid) return 'جيد';
    if (avg >= gradeRules.mutawassit) return 'متوسط';
    return 'مقبول';
}

async function generateResultsReport() {
    if (!db) return;
    const stageVal = document.getElementById('resTabStageSelect').value;
    const secVal = document.getElementById('resTabSectionSelect').value;
    const filterStatus = document.getElementById('resTabFilterStatus').value;

    const stageTitle = stageVal === 'ALL_STAGES' ? 'جميع المراحل' : 'مرحلة (' + stageVal + ')';
    const secTitle = secVal === 'ALL' ? 'جميع الشُعب' : 'شعبة (' + secVal + ')';
    document.getElementById('resultsSheetTitle').innerText = '🏆 سجل النتائج النهائية — ' + stageTitle + ' — ' + secTitle;

    const [stRes, grRes] = await Promise.all([
        db.from('students').select('*').order('full_name'),
        db.from('student_grades').select('*')
    ]);

    const allStudents = (stRes.data || []).filter(s => {
        const matchStage = stageVal === 'ALL_STAGES' || normalizeArabic(s.stage_name) === normalizeArabic(stageVal);
        if (!matchStage) return false;
        if (secVal === 'ALL') return true;
        return (s.section_name || 'أ').trim() === secVal;
    });

    const allGrades = grRes.data || [];

    let stats = {
        total: allStudents.length,
        passed: 0,
        imtiyaz: 0,
        jayyidJiddan: 0,
        jayyid: 0,
        mutawassit: 0,
        maqbool: 0,
        mukmil: 0,
        rasib: 0,
        noGrades: 0
    };

    const evaluatedStudents = allStudents.map(st => {
        let sum = 0;
        let gradedCount = 0;
        let failedSubjects = [];
        const subjectScores = {};

        cachedSubjects.forEach(sub => {
            const rec = allGrades.find(g => g.student_id === st.id && g.subject_name === sub.subject_name && (!g.stage_name || normalizeArabic(g.stage_name) === normalizeArabic(st.stage_name)));
            if (rec) {
                const score = rec.final_grade > 0 ? parseFloat(rec.final_grade) : parseFloat(rec.annual_effort);
                if (!isNaN(score) && score > 0) {
                    subjectScores[sub.subject_name] = score;
                    sum += score;
                    gradedCount++;
                    if (score < gradeRules.passMin) failedSubjects.push(sub.subject_name);
                } else {
                    subjectScores[sub.subject_name] = '-';
                }
            } else {
                subjectScores[sub.subject_name] = '-';
            }
        });

        const avg = gradedCount > 0 ? parseFloat((sum / gradedCount).toFixed(2)) : 0;
        let statusCategory = '';
        let statusBadgeHtml = '';

        if (gradedCount === 0) {
            stats.noGrades++;
            statusCategory = 'غير مرصود';
            statusBadgeHtml = '<span style="background:#e2e8f0; color:#475569; padding:3px 8px; border-radius:6px; font-weight:bold;">لم ترصد درجات</span>';
        } else if (failedSubjects.length === 0) {
            stats.passed++;
            const appr = getAppreciationLabel(avg);
            statusCategory = appr;
            if (appr === 'امتياز') {
                stats.imtiyaz++;
                statusBadgeHtml = '<span style="background:#fef08a; color:#854d0e; border:1px solid #eab308; padding:3px 8px; border-radius:6px; font-weight:bold;">🌟 ناجح (امتياز)</span>';
            } else if (appr === 'جيد جداً') {
                stats.jayyidJiddan++;
                statusBadgeHtml = '<span style="background:#dcfce7; color:#166534; padding:3px 8px; border-radius:6px; font-weight:bold;">🏅 ناجح (جيد جداً)</span>';
            } else if (appr === 'جيد') {
                stats.jayyid++;
                statusBadgeHtml = '<span style="background:#dbeafe; color:#1e40af; padding:3px 8px; border-radius:6px; font-weight:bold;">👍 ناجح (جيد)</span>';
            } else if (appr === 'متوسط') {
                stats.mutawassit++;
                statusBadgeHtml = '<span style="background:#e0f2fe; color:#0369a1; padding:3px 8px; border-radius:6px; font-weight:bold;">✅ ناجح (متوسط)</span>';
            } else {
                stats.maqbool++;
                statusBadgeHtml = '<span style="background:#f1f5f9; color:#334155; padding:3px 8px; border-radius:6px; font-weight:bold;">✔️ ناجح (مقبول)</span>';
            }
        } else if (failedSubjects.length <= gradeRules.maxMukmil) {
            stats.mukmil++;
            statusCategory = 'مكمل';
            statusBadgeHtml = '<span style="background:#fef3c7; color:#b45309; padding:3px 8px; border-radius:6px; font-weight:bold;">⚠️ مكمل (' + failedSubjects.length + ' درس: ' + failedSubjects.join('، ') + ')</span>';
        } else {
            stats.rasib++;
            statusCategory = 'راسب';
            statusBadgeHtml = '<span style="background:#fee2e2; color:#b91c1c; padding:3px 8px; border-radius:6px; font-weight:bold;">❌ راسب (' + failedSubjects.length + ' دروس)</span>';
        }

        return {
            student: st,
            subjectScores,
            sum,
            avg,
            gradedCount,
            failedCount: failedSubjects.length,
            statusCategory,
            statusBadgeHtml
        };
    });

    const passRate = stats.total > 0 ? ((stats.passed / stats.total) * 100).toFixed(1) : 0;
    document.getElementById('resultsStatsSummaryBox').innerHTML =
        '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(120px, 1fr)); gap:8px; margin-bottom:8px;">' +
            '<div style="background:#f1f5f9; border:1px solid #cbd5e1; padding:8px; border-radius:8px; text-align:center;">' +
                '<div style="font-size:12px; color:#475569;">العدد الكلي</div>' +
                '<strong style="font-size:18px; color:#0f172a;">' + stats.total + '</strong>' +
            '</div>' +
            '<div style="background:#dcfce7; border:1px solid #86efac; padding:8px; border-radius:8px; text-align:center;">' +
                '<div style="font-size:12px; color:#166534;">الناجحون (' + passRate + '%)</div>' +
                '<strong style="font-size:18px; color:#15803d;">' + stats.passed + '</strong>' +
            '</div>' +
            '<div style="background:#fef3c7; border:1px solid #fcd34d; padding:8px; border-radius:8px; text-align:center;">' +
                '<div style="font-size:12px; color:#b45309;">المكملون (1-' + gradeRules.maxMukmil + ' دروس)</div>' +
                '<strong style="font-size:18px; color:#d97706;">' + stats.mukmil + '</strong>' +
            '</div>' +
            '<div style="background:#fee2e2; border:1px solid #fca5a5; padding:8px; border-radius:8px; text-align:center;">' +
                '<div style="font-size:12px; color:#991b1b;">الراسبون (أكثر من ' + gradeRules.maxMukmil + ')</div>' +
                '<strong style="font-size:18px; color:#dc2626;">' + stats.rasib + '</strong>' +
            '</div>' +
        '</div>' +
        '<div style="background:#fff; border:1px solid #cbd5e1; padding:8px 12px; border-radius:8px; display:flex; flex-wrap:wrap; gap:12px; font-size:13px; justify-content:space-around;">' +
            '<span>🌟 <b>امتياز (' + gradeRules.imtiyaz + '+):</b> ' + stats.imtiyaz + '</span>' +
            '<span>🏅 <b>جيد جداً (' + gradeRules.jayyidJiddan + '-' + (gradeRules.imtiyaz - 0.1).toFixed(1) + '):</b> ' + stats.jayyidJiddan + '</span>' +
            '<span>👍 <b>جيد (' + gradeRules.jayyid + '-' + (gradeRules.jayyidJiddan - 0.1).toFixed(1) + '):</b> ' + stats.jayyid + '</span>' +
            '<span>✅ <b>متوسط (' + gradeRules.mutawassit + '-' + (gradeRules.jayyid - 0.1).toFixed(1) + '):</b> ' + stats.mutawassit + '</span>' +
            '<span>✔️ <b>مقبول (' + gradeRules.passMin + '-' + (gradeRules.mutawassit - 0.1).toFixed(1) + '):</b> ' + stats.maqbool + '</span>' +
        '</div>';

    const filteredList = evaluatedStudents.filter(item => {
        if (filterStatus === 'ALL') return true;
        if (filterStatus === 'PASSED') return ['امتياز', 'جيد جداً', 'جيد', 'متوسط', 'مقبول'].includes(item.statusCategory);
        return item.statusCategory === filterStatus;
    });

    const wrap = document.getElementById('resultsFullTableWrap');
    let html = '<table><thead><tr>' +
        '<th>ت</th>' +
        '<th>اسم الطالب الكامل</th>' +
        '<th>المرحلة</th>' +
        '<th>الشعبة</th>';

    cachedSubjects.forEach(sub => {
        html += '<th>' + sub.subject_name + '</th>';
    });

    html += '<th style="background:#0369a1;">المجموع</th>' +
        '<th style="background:#1e40af;">المعدل</th>' +
        '<th style="background:#0f172a;">النتيجة والتقدير</th>' +
    '</tr></thead><tbody>';

    if (filteredList.length === 0) {
        html += '<tr><td colspan="' + (cachedSubjects.length + 7) + '" style="padding:20px; color:#64748b;">لا يوجد طلبة مطابقون لهذا الاختيار.</td></tr>';
    } else {
        filteredList.forEach((item, idx) => {
            const st = item.student;
            html += '<tr>' +
                '<td>' + (idx + 1) + '</td>' +
                '<td style="font-weight:bold; text-align:right; color:#2563eb; cursor:pointer;" onclick="switchTab(\'students\'); loadStudentToForm(' + st.id + ');">' + st.full_name + '</td>' +
                '<td>' + (st.stage_name || '-') + '</td>' +
                '<td>شعبة ' + (st.section_name || 'أ') + '</td>';

            cachedSubjects.forEach(sub => {
                const sc = item.subjectScores[sub.subject_name];
                const isFail = sc !== '-' && parseFloat(sc) < gradeRules.passMin;
                const cellStyle = isFail ? 'background:#fee2e2; color:#dc2626; font-weight:bold;' : 'font-weight:bold;';
                html += '<td style="' + cellStyle + '">' + sc + '</td>';
            });

            html += '<td style="background:#e0f2fe; font-weight:bold; color:#0369a1;">' + (item.sum > 0 ? item.sum.toFixed(1) : '-') + '</td>' +
                '<td style="background:#dbeafe; font-weight:bold; color:#1e40af;">' + (item.avg > 0 ? item.avg + '%' : '-') + '</td>' +
                '<td style="text-align:right;">' + item.statusBadgeHtml + '</td>' +
            '</tr>';
        });
    }

    html += '</tbody></table>';
    wrap.innerHTML = html;
}

// =========================================================================
// الواجهة 6: القسم المالي (أقساط المراحل والدفعات + الرواتب والمشتريات + الإحصاء)
// =========================================================================

async function initFinanceTab() {
    if (!db) return;
    await syncAllLookups();
    setTodayDatesForFinance();

    const [feesRes, txRes, tcRes] = await Promise.all([
        db.from('stage_fees').select('*'),
        db.from('financial_transactions').select('*').order('tx_date', { ascending: false }).order('id', { ascending: false }),
        db.from('teachers').select('*').order('full_name')
    ]);

    cachedStageFees = feesRes.data || [];
    cachedFinanceTxs = txRes.data || [];
    cachedTeachers = tcRes.data || [];

    loadSelectedStageFee();

    const tcDrop = document.getElementById('finTeacherDropdown');
    if (tcDrop) {
        tcDrop.innerHTML = '<option value="">-- اختر مدرساً من القائمة --</option>' +
            cachedTeachers.map(t => '<option value="' + t.full_name + '">' + t.full_name + ' (' + (t.assigned_subject || '') + ')</option>').join('');
    }

    renderFinanceSummaryStats();
    renderFinanceTransactionsTable();
}

function loadSelectedStageFee() {
    const stName = document.getElementById('finStageSelect').value;
    const found = cachedStageFees.find(f => normalizeArabic(f.stage_name) === normalizeArabic(stName));
    document.getElementById('finStageAnnualFee').value = found ? found.annual_fee : '';
    document.getElementById('finStageInstallments').value = found ? found.installments_count : 4;
}

async function saveStageFeeConfig() {
    if (!db) return;
    const stage_name = document.getElementById('finStageSelect').value;
    const annual_fee = parseFloat(toEnglishDigits(document.getElementById('finStageAnnualFee').value)) || 0;
    const installments_count = parseInt(toEnglishDigits(document.getElementById('finStageInstallments').value)) || 1;

    const existing = cachedStageFees.find(f => normalizeArabic(f.stage_name) === normalizeArabic(stage_name));
    if (existing) {
        await db.from('stage_fees').update({ annual_fee, installments_count }).eq('id', existing.id);
    } else {
        await db.from('stage_fees').insert([{ stage_name, annual_fee, installments_count }]);
    }

    showAlert('✅ تم حفظ قسط وعدد دفعات مرحلة (' + stage_name + ') بنجاح!');
    await initFinanceTab();
}

async function searchFinanceStudent() {
    if (!db) return;
    const rawQ = document.getElementById('finStudentSearch').value.trim();
    const drop = document.getElementById('finStudentDropdown');
    if (!rawQ) { drop.innerHTML = ''; return; }

    const { data } = await db.from('students').select('*').order('full_name');
    const normQ = normalizeArabic(rawQ);
    const matches = (data || []).filter(s => normalizeArabic(s.full_name).includes(normQ));

    if (matches.length === 0) {
        drop.innerHTML = '<p style="color:#64748b; font-size:12px; margin:4px 0 0 0;">لا يوجد طالب مطابق.</p>';
        return;
    }

    drop.innerHTML = matches.slice(0, 6).map(s =>
        '<div style="background:#fff; border:1px solid #86efac; padding:6px 10px; border-radius:6px; margin-top:4px; display:flex; justify-content:space-between; align-items:center;">' +
            '<span><b>' + s.full_name + '</b> (' + (s.stage_name || '-') + ')</span>' +
            '<button type="button" class="btn-sm" style="background:#16a34a;" onclick="selectFinanceStudent(' + s.id + ', \'' + s.full_name + '\', \'' + (s.stage_name || '') + '\')">اختيار ✅</button>' +
        '</div>'
    ).join('');
}

function selectFinanceStudent(id, name, stageName) {
    document.getElementById('finSelectedStudentId').value = id;
    document.getElementById('finStudentSearch').value = name;
    document.getElementById('finStudentDropdown').innerHTML = '';

    const feeCfg = cachedStageFees.find(f => normalizeArabic(f.stage_name) === normalizeArabic(stageName));
    const totalFee = feeCfg ? parseFloat(feeCfg.annual_fee) : 0;
    const reqInstallments = feeCfg ? parseInt(feeCfg.installments_count) : 1;

    const studentTxs = cachedFinanceTxs.filter(t => t.tx_type === 'INCOME' && t.student_id === id);
    const paidSum = studentTxs.reduce((acc, item) => acc + (parseFloat(item.amount) || 0), 0);
    const remaining = Math.max(0, totalFee - paidSum);
    const nextInstNo = studentTxs.length + 1;

    document.getElementById('finInstallmentNo').value = nextInstNo;
    if (remaining > 0 && reqInstallments > 0) {
        document.getElementById('finIncomeAmount').value = Math.round(totalFee / reqInstallments);
    }

    const infoBox = document.getElementById('finStudentBalanceInfo');
    infoBox.style.display = 'block';
    infoBox.dataset.stageName = stageName;
    infoBox.innerHTML =
        '<div><b>👤 الطالب:</b> ' + name + ' | <b>المرحلة:</b> ' + stageName + '</div>' +
        '<div style="margin-top:4px; display:flex; flex-wrap:wrap; gap:10px;">' +
            '<span>💰 القسط الكلي: <b>' + formatMoney(totalFee) + '</b></span>' +
            '<span style="color:#15803d;">✅ المدفوع: <b>' + formatMoney(paidSum) + '</b></span>' +
            '<span style="color:#dc2626;">⏳ المتبقي: <b>' + formatMoney(remaining) + '</b></span>' +
            '<span style="color:#1e40af;">🔢 الدفعات المسددة: <b>' + studentTxs.length + ' من ' + reqInstallments + '</b></span>' +
        '</div>';
}

async function saveStudentIncomeTx() {
    if (!db) return;
    const student_id = parseInt(document.getElementById('finSelectedStudentId').value) || null;
    const person_name = document.getElementById('finStudentSearch').value.trim();
    const amount = parseFloat(toEnglishDigits(document.getElementById('finIncomeAmount').value)) || 0;
    const installment_no = parseInt(toEnglishDigits(document.getElementById('finInstallmentNo').value)) || 1;
    const tx_date = document.getElementById('finIncomeDate').value || new Date().toISOString().split('T')[0];
    const notes = document.getElementById('finIncomeNotes').value.trim();
    const stage_name = document.getElementById('finStudentBalanceInfo').dataset.stageName || '';

    if (!person_name || amount <= 0) return showAlert('يرجى اختيار الطالب وإدخال مبلغ الدفعة!', true);

    const { error } = await db.from('financial_transactions').insert([{
        tx_type: 'INCOME',
        category: 'أقساط دراسية',
        student_id,
        person_name,
        stage_name,
        installment_no,
        amount,
        tx_date,
        notes
    }]);

    if (error) return showAlert('خطأ: ' + error.message, true);

    document.getElementById('finIncomeAmount').value = '';
    document.getElementById('finIncomeNotes').value = '';
    showAlert('✅ تم تسجيل قبض الدفعة المالية بنجاح!');
    await initFinanceTab();
    if (student_id) selectFinanceStudent(student_id, person_name, stage_name);
}

function toggleExpenseTeacherSelect() {
    const cat = document.getElementById('finExpenseCat').value;
    document.getElementById('finTeacherSelectWrap').style.display = cat === 'راتب مدرس / موظف' ? 'block' : 'none';
}

function fillTeacherNameToExpense() {
    const val = document.getElementById('finTeacherDropdown').value;
    if (val) document.getElementById('finExpensePerson').value = val;
}

async function saveExpenseTx() {
    if (!db) return;
    const category = document.getElementById('finExpenseCat').value;
    const person_name = document.getElementById('finExpensePerson').value.trim();
    const amount = parseFloat(toEnglishDigits(document.getElementById('finExpenseAmount').value)) || 0;
    const tx_date = document.getElementById('finExpenseDate').value || new Date().toISOString().split('T')[0];
    const notes = document.getElementById('finExpenseNotes').value.trim();

    if (!person_name || amount <= 0) return showAlert('يرجى إدخال اسم المستلم/البيان ومبلغ الصرف!', true);

    const { error } = await db.from('financial_transactions').insert([{
        tx_type: 'EXPENSE',
        category,
        person_name,
        amount,
        tx_date,
        notes
    }]);

    if (error) return showAlert('خطأ: ' + error.message, true);

    document.getElementById('finExpensePerson').value = '';
    document.getElementById('finExpenseAmount').value = '';
    document.getElementById('finExpenseNotes').value = '';
    showAlert('✅ تم تسجيل سند الصرف بنجاح!');
    await initFinanceTab();
}

async function deleteFinanceTx(id) {
    if (!db || !confirm('هل تريد حذف هذا القيد المالي نهائياً؟')) return;
    await db.from('financial_transactions').delete().eq('id', id);
    showAlert('تم حذف القيد المالي');
    await initFinanceTab();
}

function renderFinanceSummaryStats() {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const currentMonthPrefix = todayStr.substring(0, 7);
    const currentYearPrefix = todayStr.substring(0, 4);

    let dayIn = 0, dayOut = 0;
    let monthIn = 0, monthOut = 0;
    let yearIn = 0, yearOut = 0;

    cachedFinanceTxs.forEach(t => {
        const amt = parseFloat(t.amount) || 0;
        const d = t.tx_date || '';
        const isInc = t.tx_type === 'INCOME';

        if (d === todayStr) {
            if (isInc) dayIn += amt; else dayOut += amt;
        }
        if (d.startsWith(currentMonthPrefix)) {
            if (isInc) monthIn += amt; else monthOut += amt;
        }
        if (d.startsWith(currentYearPrefix)) {
            if (isInc) yearIn += amt; else yearOut += amt;
        }
    });

    const box = document.getElementById('financeSummaryCards');
    box.innerHTML =
        '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:10px;">' +
            '<div style="background:#f8fafc; border:2px solid #93c5fd; border-radius:10px; padding:10px;">' +
                '<div style="font-weight:bold; color:#1e3a8a; border-bottom:1px solid #cbd5e1; padding-bottom:4px; margin-bottom:6px;">📅 إحصائية اليوم (' + todayStr + ')</div>' +
                '<div style="color:#15803d;">مدخولات اليوم: <b>' + formatMoney(dayIn) + '</b></div>' +
                '<div style="color:#dc2626;">مصروفات اليوم: <b>' + formatMoney(dayOut) + '</b></div>' +
                '<div style="color:#0f172a; margin-top:4px; border-top:1px dashed #cbd5e1; padding-top:4px;">الصافي اليومي: <b>' + formatMoney(dayIn - dayOut) + '</b></div>' +
            '</div>' +
            '<div style="background:#f8fafc; border:2px solid #86efac; border-radius:10px; padding:10px;">' +
                '<div style="font-weight:bold; color:#166534; border-bottom:1px solid #cbd5e1; padding-bottom:4px; margin-bottom:6px;">🗓️ إحصائية الشهر الحالي (' + currentMonthPrefix + ')</div>' +
                '<div style="color:#15803d;">مدخولات الشهر: <b>' + formatMoney(monthIn) + '</b></div>' +
                '<div style="color:#dc2626;">مصروفات الشهر: <b>' + formatMoney(monthOut) + '</b></div>' +
                '<div style="color:#0f172a; margin-top:4px; border-top:1px dashed #cbd5e1; padding-top:4px;">الصافي الشهري: <b>' + formatMoney(monthIn - monthOut) + '</b></div>' +
            '</div>' +
            '<div style="background:#f8fafc; border:2px solid #fcd34d; border-radius:10px; padding:10px;">' +
                '<div style="font-weight:bold; color:#92400e; border-bottom:1px solid #cbd5e1; padding-bottom:4px; margin-bottom:6px;">📆 إحصائية السنة الحالية (' + currentYearPrefix + ')</div>' +
                '<div style="color:#15803d;">مدخولات السنة: <b>' + formatMoney(yearIn) + '</b></div>' +
                '<div style="color:#dc2626;">مصروفات السنة: <b>' + formatMoney(yearOut) + '</b></div>' +
                '<div style="color:#0f172a; margin-top:4px; border-top:1px dashed #cbd5e1; padding-top:4px;">الصافي السنوي: <b>' + formatMoney(yearIn - yearOut) + '</b></div>' +
            '</div>' +
        '</div>';
}

function renderFinanceTransactionsTable() {
    const typeFilter = document.getElementById('finFilterType').value;
    const periodFilter = document.getElementById('finFilterPeriod').value;

    const todayStr = new Date().toISOString().split('T')[0];
    const monthPrefix = todayStr.substring(0, 7);
    const yearPrefix = todayStr.substring(0, 4);

    const list = cachedFinanceTxs.filter(t => {
        if (typeFilter !== 'ALL' && t.tx_type !== typeFilter) return false;
        const d = t.tx_date || '';
        if (periodFilter === 'TODAY' && d !== todayStr) return false;
        if (periodFilter === 'MONTH' && !d.startsWith(monthPrefix)) return false;
        if (periodFilter === 'YEAR' && !d.startsWith(yearPrefix)) return false;
        return true;
    });

    const wrap = document.getElementById('financeTransactionsTableWrap');
    let html = '<table><thead><tr>' +
        '<th>ت</th>' +
        '<th>نوع الحركة</th>' +
        '<th>التصنيف</th>' +
        '<th>الاسم / البيان</th>' +
        '<th>المرحلة / الدفعة</th>' +
        '<th>المبلغ</th>' +
        '<th>التاريخ</th>' +
        '<th>ملاحظات</th>' +
        '<th class="no-print">حذف</th>' +
    '</tr></thead><tbody>';

    if (list.length === 0) {
        html += '<tr><td colspan="9" style="padding:20px; color:#64748b;">لا توجد قيود مالية مطابقة للعرض حالياً.</td></tr>';
    } else {
        list.forEach((t, idx) => {
            const isInc = t.tx_type === 'INCOME';
            const badge = isInc
                ? '<span style="background:#dcfce7; color:#15803d; padding:3px 8px; border-radius:6px; font-weight:bold;">💵 قبض (مدخول)</span>'
                : '<span style="background:#fee2e2; color:#dc2626; padding:3px 8px; border-radius:6px; font-weight:bold;">💸 صرف (مصروف)</span>';
            const detail = isInc
                ? ((t.stage_name || '-') + ' — دفعة رقم (' + (t.installment_no || 1) + ')')
                : '-';

            html += '<tr>' +
                '<td>' + (idx + 1) + '</td>' +
                '<td>' + badge + '</td>' +
                '<td>' + (t.category || '-') + '</td>' +
                '<td style="font-weight:bold; text-align:right;">' + (t.person_name || '-') + '</td>' +
                '<td>' + detail + '</td>' +
                '<td style="font-weight:bold; color:' + (isInc ? '#15803d' : '#dc2626') + ';">' + formatMoney(t.amount) + '</td>' +
                '<td>' + (t.tx_date || '-') + '</td>' +
                '<td>' + (t.notes || '-') + '</td>' +
                '<td class="no-print"><button type="button" onclick="deleteFinanceTx(' + t.id + ')" style="background:#dc2626; color:#fff; border:none; border-radius:5px; padding:4px 8px; cursor:pointer;">🗑️</button></td>' +
            '</tr>';
        });
    }

    html += '</tbody></table>';
    wrap.innerHTML = html;
}

// =========================================================================
// الواجهة 7: إدارة البيانات (النسخ الاحتياطي والاستعادة)
// =========================================================================

async function initBackupTab() {
    if (!db) return;
    const box = document.getElementById('backupStatusSummary');
    const [st, gr, tc, tx] = await Promise.all([
        db.from('students').select('id', { count: 'exact', head: true }),
        db.from('student_grades').select('id', { count: 'exact', head: true }),
        db.from('teachers').select('id', { count: 'exact', head: true }),
        db.from('financial_transactions').select('id', { count: 'exact', head: true })
    ]);

    box.innerHTML =
        '<div style="font-weight:bold; color:#1e3a8a; margin-bottom:6px;">📊 إحصائية البيانات المحفوظة حالياً في قاعدة البيانات السحابية:</div>' +
        '<div style="display:flex; flex-wrap:wrap; gap:14px;">' +
            '<span>👨‍🎓 الطلبة: <b>' + (st.count || 0) + '</b></span>' +
            '<span>📝 قيود الدرجات: <b>' + (gr.count || 0) + '</b></span>' +
            '<span>👨‍🏫 المدرسين والملاك: <b>' + (tc.count || 0) + '</b></span>' +
            '<span>💰 القيود المالية: <b>' + (tx.count || 0) + '</b></span>' +
        '</div>';
}

async function downloadFullBackup() {
    if (!db) return;
    showAlert('⏳ جاري تجهيز ملف النسخة الاحتياطية الكاملة...');

    const [stages, sections, subjects, students, grades, teachers, stageFees, financeTxs] = await Promise.all([
        db.from('stages').select('*'),
        db.from('sections').select('*'),
        db.from('subjects').select('*'),
        db.from('students').select('*'),
        db.from('student_grades').select('*'),
        db.from('teachers').select('*'),
        db.from('stage_fees').select('*'),
        db.from('financial_transactions').select('*')
    ]);

    const backupObject = {
        app: 'SmartSchoolSystem',
        school_name: localStorage.getItem('custom_school_name') || 'نظام المدرسة الذكية',
        exported_at: new Date().toISOString(),
        grade_rules: gradeRules,
        data: {
            stages: stages.data || [],
            sections: sections.data || [],
            subjects: subjects.data || [],
            students: students.data || [],
            student_grades: grades.data || [],
            teachers: teachers.data || [],
            stage_fees: stageFees.data || [],
            financial_transactions: financeTxs.data || []
        }
    };

    const blob = new Blob([JSON.stringify(backupObject, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateTag = new Date().toISOString().split('T')[0];
    a.href = url;
    a.download = 'School_Backup_' + dateTag + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showAlert('✅ تم تحميل ملف النسخة الاحتياطية بنجاح! يمكنك حفظه على الهارد الخارجي أو رفعه للسحابة.');
}

async function restoreFullBackup() {
    if (!db) return;
    const fileInput = document.getElementById('backupFileInput');
    if (!fileInput.files || fileInput.files.length === 0) {
        return showAlert('يرجى اختيار ملف النسخة الاحتياطية (.json) أولاً!', true);
    }

    if (!confirm('هل أنت متأكد من استعادة البيانات من هذا الملف؟ سيتم دمج وتحديث السجلات في النظام.')) return;

    const btn = document.getElementById('btnRestoreBackup');
    btn.disabled = true; btn.innerText = 'جاري رفع واستعادة البيانات... ⏳';

    try {
        const text = await fileInput.files[0].text();
        const parsed = JSON.parse(text);
        if (!parsed.data) throw new Error('صيغة الملف غير صالحة!');

        if (parsed.school_name) {
            localStorage.setItem('custom_school_name', parsed.school_name);
            loadSchoolSettings();
        }
        if (parsed.grade_rules) {
            gradeRules = parsed.grade_rules;
            localStorage.setItem('school_grade_rules', JSON.stringify(gradeRules));
            loadGradeRules();
        }

        const d = parsed.data;
        if (d.stages && d.stages.length > 0) await db.from('stages').upsert(d.stages);
        if (d.sections && d.sections.length > 0) await db.from('sections').upsert(d.sections);
        if (d.subjects && d.subjects.length > 0) await db.from('subjects').upsert(d.subjects);
        if (d.students && d.students.length > 0) await db.from('students').upsert(d.students);
        if (d.student_grades && d.student_grades.length > 0) await db.from('student_grades').upsert(d.student_grades);
        if (d.teachers && d.teachers.length > 0) await db.from('teachers').upsert(d.teachers);
        if (d.stage_fees && d.stage_fees.length > 0) await db.from('stage_fees').upsert(d.stage_fees);
        if (d.financial_transactions && d.financial_transactions.length > 0) await db.from('financial_transactions').upsert(d.financial_transactions);

        await syncAllLookups();
        await renderTopStatsBanner();
        await initBackupTab();
        showAlert('✅ تمت استعادة جميع بيانات النسخة الاحتياطية بنجاح!');
    } catch (err) {
        showAlert('❌ خطأ أثناء استعادة الملف: ' + err.message, true);
    }

    btn.disabled = false; btn.innerText = '🔄 رفع واستعادة البيانات إلى النظام';
}
