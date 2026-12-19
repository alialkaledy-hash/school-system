// 1. الساعة والتقويم الفعال
function updateClockAndDate() {
    const now = new Date();
    document.getElementById('liveClock').innerText = now.toLocaleTimeString('en-US', { hour12: true });
    const dateOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    document.getElementById('liveDate').innerText = '📅 ' + now.toLocaleDateString('ar-IQ', dateOptions);
}
setInterval(updateClockAndDate, 1000);
updateClockAndDate();

// 2. الاتصال بقاعدة بيانات Supabase
let db = null;
const proto = 'https://';
const projRef = 'mjaqbngehvxmvldqjawu';
const SUPABASE_URL = proto + projRef + '.supabase.co';
const SUPABASE_KEY = 'sb_publishable_ImKWOviF5IoxIPhD1VLiMg_x14gcfIe';

const defaultPhotoSVG = "data:image/svg+xml,%3Csvg xmlns='http://w3.org' width='135' height='150'%3E%3Crect width='100%25' height='100%25' fill='%23e2e8f0'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%2364748b' font-size='14'%3Eصورة شخصية%3C/text%3E%3C/svg%3E";

(function loadSupabaseLib() {
    const s = document.createElement('script');
    s.src = proto + 'cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
    s.onload = function() {
        db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        loadSchoolBranding();
    };
    document.head.appendChild(s);
})();

let currentRole = '';
let loggedTeacher = null;
let loggedStudent = null;
let currentSelectedSection = 'أ';
let cachedTeachersList = [];

async function loadSchoolBranding() {
    if (!db) return;
    try {
        const { data } = await db.from('admin_settings').select('*').eq('id', 1).single();
        if (data) {
            if (data.school_name) document.getElementById('displaySchoolName').innerText = '🏫 ' + data.school_name;
            if (data.school_logo) {
                const img = document.getElementById('displaySchoolLogo');
                img.src = data.school_logo;
                img.style.display = 'block';
            }
        }
    } catch (err) { console.log(err); }
}

function showAlert(msg, isErr = false) {
    const box = document.getElementById('alertBox');
    box.style.display = 'block';
    box.style.background = isErr ? '#dc2626' : '#16a34a';
    box.style.color = '#ffffff';
    box.innerText = msg;
    setTimeout(() => { box.style.display = 'none'; }, 4000);
}

function previewLocalImage(input, imgId) {
    if (input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = e => { document.getElementById(imgId).src = e.target.result; };
        reader.readAsDataURL(input.files[0]);
    }
}

function printElement(elementId) {
    document.querySelectorAll('.print-target').forEach(el => el.classList.remove('print-target'));
    document.getElementById(elementId).classList.add('print-target');
    window.print();
}

function switchView(viewId) {
    document.querySelectorAll('.container > .section').forEach(s => s.classList.remove('active'));
    document.getElementById('view-' + viewId).classList.add('active');
}

function switchAdminTab(tab) {
    document.querySelectorAll('#view-admin .section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('#view-admin .tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('asec-' + tab).classList.add('active');
    document.getElementById('atab-' + tab).classList.add('active');
    if (tab === 'students') renderStudentSubjectsGrid();
    if (tab === 'sections') {
        // تفريغ الفلتر الافتراضي عند فتح التبويب لعرض جميع طلاب الشعبة فوراً
        const stageInput = document.getElementById('secTabStageInput');
        if (stageInput && stageInput.value === 'الخامس الابتدائي') stageInput.value = '';
        renderSectionExcelTable(currentSelectedSection);
    }
    if (tab === 'staff') loadTeachersCards();
    if (tab === 'stats') loadSchoolStatistics();
    if (tab === 'settings') { loadSubjects(); loadSettingsData(); }
}

function switchTeacherTab(tab) {
    document.querySelectorAll('#view-teacher .section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('#view-teacher .tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('tsec-' + tab).classList.add('active');
    document.getElementById('ttab-' + tab).classList.add('active');
    if (tab === 'sections') renderTeacherSectionTable();
    if (tab === 'att' || tab === 'grades') loadTeacherStudents();
}

function openLogin(role) {
    currentRole = role;
    const titles = { admin: '🏛️ دخول الإدارة المدرسية', teacher: '👨‍🏫 دخول بوابة الأساتذة', parent: '👨‍👩‍👦 دخول أولياء الأمور' };
    document.getElementById('loginTitle').innerText = titles[role];
    document.getElementById('loginUser').value = '';
    document.getElementById('loginPass').value = '';
    switchView('login');
}

async function handleLogin() {
    const u = document.getElementById('loginUser').value.trim();
    const p = document.getElementById('loginPass').value.trim();
    if (!u || !p) return showAlert('يرجى إدخال اسم المستخدم وكلمة المرور', true);

    if (currentRole === 'admin') {
        let validUser = 'admin';
        let validPass = '123456';
        if (db) {
            const { data } = await db.from('admin_settings').select('*').eq('id', 1).single();
            if (data) { validUser = data.admin_username; validPass = data.admin_password; }
        }
        if (u === validUser && p === validPass) {
            switchView('admin');
            renderStudentSubjectsGrid();
            showAlert('مرحباً بك في لوحة الإدارة المدرسية');
        } else {
            showAlert('بيانات دخول الإدارة غير صحيحة!', true);
        }
    } else if (currentRole === 'teacher') {
        if (!db) return showAlert('جاري تحميل الاتصال، حاول بعد ثانية', true);
        const { data } = await db.from('teachers').select('*').eq('username', u).eq('password', p).single();
        if (data) {
            loggedTeacher = data;
            document.getElementById('teacherWelcome').innerText = '👨‍🏫 أ. ' + data.full_name;
            document.getElementById('teacherMeta').innerText = `المادة: ${data.assigned_subject || '-'} | المرحلة: ${data.assigned_stage || '-'}`;
            if (data.assigned_section) document.getElementById('teacherViewSectionSelect').value = data.assigned_section;
            switchView('teacher');
            renderTeacherSectionTable();
            loadTeacherStudents();
        } else {
            showAlert('يوزر أو باسورد الأستاذ غير صحيح!', true);
        }
    } else if (currentRole === 'parent') {
        if (!db) return showAlert('جاري تحميل الاتصال، حاول بعد ثانية', true);
        const { data } = await db.from('students').select('*').eq('parent_username', u).eq('parent_password', p).single();
        if (data) {
            loggedStudent = data;
            switchView('parent');
            loadParentView();
        } else {
            showAlert('يوزر أو باسورد ولي الأمر غير صحيح!', true);
        }
    }
}

async function uploadDoc(fileInputId) {
    if (!db) return null;
    const fileInput = document.getElementById(fileInputId);
    if (!fileInput || !fileInput.files || fileInput.files.length === 0) return null;
    try {
        const file = fileInput.files[0];
        const fileName = Date.now() + '_' + Math.random().toString(36).substring(2, 8) + '.' + file.name.split('.').pop();
        const { error } = await db.storage.from('school-docs').upload(fileName, file);
        if (error) return null;
        const { data } = db.storage.from('school-docs').getPublicUrl(fileName);
        return data.publicUrl;
    } catch (e) { return null; }
}

// =========================================================================
// 1. نافذة ملف الطالب والإدخال والبحث المباشر
// =========================================================================

async function searchStudentsLive() {
    if (!db) return;
    const q = document.getElementById('searchStudentInput').value.trim();
    const drop = document.getElementById('searchStudentDropdown');
    if (!q) { drop.innerHTML = ''; return; }

    const { data } = await db.from('students').select('*').ilike('full_name', `%${q}%`).limit(8);
    if (!data || data.length === 0) {
        drop.innerHTML = '<p style="color:#64748b; font-size:14px; margin:6px 0 0 0;">لا يوجد طالب بهذا الاسم (يمكنك إدخاله كقيد جديد بالأسفل).</p>';
        return;
    }

    drop.innerHTML = data.map(s => `
        <div style="background:#fff; border:1px solid #93c5fd; padding:8px 12px; border-radius:8px; margin-top:6px; display:flex; justify-content:space-between; align-items:center; cursor:pointer;" onclick="loadStudentIntoForm(${s.id})">
            <span>👤 <b>${s.full_name}</b> (${s.stage_name || '-'} / شعبة ${s.section_name || 'أ'})</span>
            <span style="color:#2563eb; font-weight:bold; font-size:14px;">اضغط لجلب البيانات والدرجات ⬅️</span>
        </div>
    `).join('');
}

function resetStudentFormForNew() {
    document.getElementById('editingStudentId').value = '';
    document.getElementById('studentFormHeader').innerText = '📋 استمارة إدخال قيد طالب جديد';
    ['stName', 'stAge', 'stPhone', 'stAddress', 'stParentUser', 'stParentPass', 'stNotes', 'fileStPhoto', 'searchStudentInput'].forEach(id => {
        document.getElementById(id).value = '';
    });
    document.getElementById('searchStudentDropdown').innerHTML = '';
    document.getElementById('stPhotoPreview').src = defaultPhotoSVG;
    document.getElementById('stPresentCountBadge').innerText = '✅ عدد أيام الحضور: 0';
    document.getElementById('stAbsentCountBadge').innerText = '❌ عدد أيام الغياب: 0';
    renderStudentSubjectsGrid([]);
    document.getElementById('stName').focus();
}

async function loadStudentIntoForm(studentId) {
    if (!db) return;
    document.getElementById('searchStudentDropdown').innerHTML = '';
    const { data: s } = await db.from('students').select('*').eq('id', studentId).single();
    if (!s) return;

    document.getElementById('editingStudentId').value = s.id;
    document.getElementById('studentFormHeader').innerText = `📋 ملف الطالب: ${s.full_name} (عرض وتعديل)`;
    document.getElementById('stName').value = s.full_name || '';
    document.getElementById('stStage').value = s.stage_name || '';
    document.getElementById('stSection').value = s.section_name || 'أ';
    document.getElementById('stGender').value = s.gender || 'ذكر';
    document.getElementById('stAge').value = s.age || '';
    document.getElementById('stHealth').value = s.health_status || 'سليم';
    document.getElementById('stFamily').value = s.family_status || 'الأبوان معاً';
    document.getElementById('stEcon').value = s.economic_level || 'متوسط';
    document.getElementById('stJob').value = s.parents_job || 'كسبة';
    document.getElementById('stPhone').value = s.parent_phone || '';
    document.getElementById('stAddress').value = s.address || '';
    document.getElementById('stParentUser').value = s.parent_username || '';
    document.getElementById('stParentPass').value = s.parent_password || '';
    document.getElementById('stNotes').value = s.notes || '';
    document.getElementById('stPhotoPreview').src = s.student_photo || defaultPhotoSVG;

    const { data: grades } = await db.from('grades_summary').select('*').eq('student_id', s.id);
    await renderStudentSubjectsGrid(grades || []);

    const { data: att } = await db.from('attendance').select('*').eq('student_id', s.id);
    const presentCount = (att || []).filter(a => a.status === 'حاضر').length;
    const absentCount = (att || []).filter(a => a.status === 'غائب').length;
    document.getElementById('stPresentCountBadge').innerText = `✅ عدد أيام الحضور: ${presentCount}`;
    document.getElementById('stAbsentCountBadge').innerText = `❌ عدد أيام الغياب: ${absentCount}`;

    showAlert(`تم جلب ملف الطالب (${s.full_name}) ودرجاته السابقة`);
}

async function renderStudentSubjectsGrid(existingGrades = []) {
    const stage = document.getElementById('stStage').value.trim();
    let subList = ['اللغة العربية', 'الرياضيات', 'العلوم', 'اللغة الإنجليزية', 'التربية الإسلامية', 'الاجتماعيات'];
    
    if (db && stage) {
        const { data: dbSubs } = await db.from('subjects').select('*').ilike('stage_name', `%${stage}%`);
        if (dbSubs && dbSubs.length > 0) subList = dbSubs.map(x => x.subject_name);
    }

    const tbody = document.getElementById('studentSubjectsGradesBody');
    tbody.innerHTML = subList.map((sub) => {
        const g = existingGrades.find(item => item.subject_name === sub) || {};
        return `<tr data-subject="${sub}">
            <td style="font-weight:bold; background:#f8fafc;">${sub}</td>
            <td><input type="number" class="grade-input-cell g-m1t1" value="${g.m1_t1 || ''}" oninput="recalcRow(this)"></td>
            <td><input type="number" class="grade-input-cell g-m2t1" value="${g.m2_t1 || ''}" oninput="recalcRow(this)"></td>
            <td class="g-t1avg" style="font-weight:bold;">${g.t1_avg || '-'}</td>
            <td><input type="number" class="grade-input-cell g-mid" value="${g.mid_year || ''}" oninput="recalcRow(this)"></td>
            <td><input type="number" class="grade-input-cell g-m1t2" value="${g.m1_t2 || ''}" oninput="recalcRow(this)"></td>
            <td><input type="number" class="grade-input-cell g-m2t2" value="${g.m2_t2 || ''}" oninput="recalcRow(this)"></td>
            <td class="g-t2avg" style="font-weight:bold;">${g.t2_avg || '-'}</td>
            <td class="g-effort" style="background:#e0f2fe; font-weight:bold; color:#0369a1;">${g.annual_effort || '-'}</td>
            <td><input type="number" class="grade-input-cell g-final" value="${g.final_exam || ''}" oninput="recalcRow(this)"></td>
            <td class="g-fingrade" style="background:#dcfce7; font-weight:bold; color:#15803d;">${g.final_grade || '-'}</td>
        </tr>`;
    }).join('');
    recalcAllRows();
}

function recalcRow(inputEl) {
    const tr = inputEl.closest('tr');
    const m1t1 = parseFloat(tr.querySelector('.g-m1t1').value) || 0;
    const m2t1 = parseFloat(tr.querySelector('.g-m2t1').value) || 0;
    const mid = parseFloat(tr.querySelector('.g-mid').value) || 0;
    const m1t2 = parseFloat(tr.querySelector('.g-m1t2').value) || 0;
    const m2t2 = parseFloat(tr.querySelector('.g-m2t2').value) || 0;
    const fin = parseFloat(tr.querySelector('.g-final').value) || 0;

    const hasAny = tr.querySelector('.g-m1t1').value !== '' || tr.querySelector('.g-mid').value !== '' || tr.querySelector('.g-m1t2').value !== '';
    if (!hasAny) return;

    const t1 = ((m1t1 + m2t1) / 2).toFixed(1);
    const t2 = ((m1t2 + m2t2) / 2).toFixed(1);
    const effort = ((parseFloat(t1) + mid + parseFloat(t2)) / 3).toFixed(1);
    const finGrade = fin > 0 ? Math.round((parseFloat(effort) + fin) / 2) : 0;

    tr.querySelector('.g-t1avg').innerText = t1;
    tr.querySelector('.g-t2avg').innerText = t2;
    tr.querySelector('.g-effort').innerText = effort;
    tr.querySelector('.g-fingrade').innerText = finGrade > 0 ? finGrade : '-';
    recalcAllRows();
}

function recalcAllRows() {
    const rows = document.querySelectorAll('#studentSubjectsGradesBody tr');
    let total = 0, count = 0, failed = 0;
    rows.forEach(tr => {
        const fg = parseFloat(tr.querySelector('.g-fingrade').innerText);
        const ef = parseFloat(tr.querySelector('.g-effort').innerText);
        const val = !isNaN(fg) ? fg : (!isNaN(ef) ? ef : NaN);
        if (!isNaN(val) && val > 0) {
            total += val; count++;
            if (val < 50) failed++;
        }
    });
    const avg = count > 0 ? (total / count).toFixed(2) : 0;
    const res = count === 0 ? '-' : (failed === 0 ? (avg >= 90 ? 'ناجح ومتميز 🌟' : 'ناجح ✅') : (failed <= 2 ? `مكمل بـ (${failed}) ⚠️` : 'راسب ❌'));
    document.getElementById('stFinalAvgBadge').innerText = `المجموع: ${total.toFixed(1)} | المعدل: ${avg}% | النتيجة: ${res}`;
}

async function saveStudentAndGrades() {
    if (!db) return showAlert('جاري الاتصال، اضغط مرة أخرى', true);
    const full_name = document.getElementById('stName').value.trim();
    if (!full_name) return showAlert('يرجى كتابة اسم الطالب أولاً!', true);

    const btn = document.getElementById('btnSaveStudent');
    btn.disabled = true; btn.innerText = 'جاري الحفظ... ⏳';

    const editId = document.getElementById('editingStudentId').value;
    const photoUrl = await uploadDoc('fileStPhoto');

    const studentPayload = {
        full_name,
        stage_name: document.getElementById('stStage').value.trim(),
        section_name: document.getElementById('stSection').value,
        gender: document.getElementById('stGender').value,
        age: parseInt(document.getElementById('stAge').value) || null,
        health_status: document.getElementById('stHealth').value,
        family_status: document.getElementById('stFamily').value,
        economic_level: document.getElementById('stEcon').value,
        parents_job: document.getElementById('stJob').value,
        parent_phone: document.getElementById('stPhone').value.trim(),
        address: document.getElementById('stAddress').value.trim(),
        parent_username: document.getElementById('stParentUser').value.trim() || null,
        parent_password: document.getElementById('stParentPass').value.trim() || null,
        notes: document.getElementById('stNotes').value.trim()
    };
    if (photoUrl) studentPayload.student_photo = photoUrl;

    let studentId = editId;
    if (editId) {
        await db.from('students').update(studentPayload).eq('id', editId);
    } else {
        const { data: inserted, error } = await db.from('students').insert([studentPayload]).select().single();
        if (error) { btn.disabled = false; btn.innerText = 'حفظ معلومات ودرجات الطالب والانتقال للقيد التالي ⏭️'; return showAlert('خطأ: ' + error.message, true); }
        studentId = inserted.id;
    }

    const rows = document.querySelectorAll('#studentSubjectsGradesBody tr');
    for (const tr of rows) {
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

            await db.from('grades_summary').delete().eq('student_id', studentId).eq('subject_name', sub);
            await db.from('grades_summary').insert([{
                student_id: studentId, student_name: full_name,
                stage_name: studentPayload.stage_name, section_name: studentPayload.section_name,
                subject_name: sub, teacher_name: 'الإدارة',
                m1_t1, m2_t1, t1_avg, mid_year, m1_t2, m2_t2, t2_avg,
                annual_effort, final_exam, final_grade, is_exported: true
            }]);
        }
    }

    btn.disabled = false;
    btn.innerText = 'حفظ معلومات ودرجات الطالب والانتقال للقيد التالي ⏭️';
    resetStudentFormForNew();
    showAlert('✅ تم حفظ معلومات ودرجات الطالب بنجاح! جاهز لإدخال القيد التالي');
}

// =========================================================================
// 2. نافذة الشُعب (استدعاء مرن ومضمون لطلاب كل شعبة)
// =========================================================================

function selectSectionTab(secName, btnEl) {
    currentSelectedSection = secName;
    document.querySelectorAll('#sectionsButtonsBar .sec-pill').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');
    renderSectionExcelTable(secName);
}

async function renderSectionExcelTable(sectionName) {
    if (!db) return;
    const stageInputEl = document.getElementById('secTabStageInput');
    const stage = stageInputEl ? stageInputEl.value.trim() : '';
    document.getElementById('sectionSheetTitle').innerText = `📋 سجل درجات (${stage || 'جميع المراحل'}) — شعبة (${sectionName})`;

    // جلب جميع طلاب الشعبة المختارة مع فلترة مرنة للمرحلة إن كُتبت
    let stQuery = db.from('students').select('*').eq('section_name', sectionName).order('full_name');
    if (stage) stQuery = stQuery.ilike('stage_name', `%${stage}%`);
    const { data: students } = await stQuery;

    let subQuery = db.from('subjects').select('*');
    if (stage) subQuery = subQuery.ilike('stage_name', `%${stage}%`);
    const { data: subjects } = await subQuery;

    const { data: grades } = await db.from('grades_summary').select('*').eq('section_name', sectionName).eq('is_exported', true);

    const wrap = document.getElementById('sectionExcelTableWrap');
    if (!students || students.length === 0) {
        // عرض المراحل الموجودة فعلياً في قاعدة البيانات لمساعدة المستخدم
        const { data: allSt } = await db.from('students').select('stage_name, section_name');
        const existingInfo = (allSt && allSt.length > 0) 
            ? [...new Set(allSt.map(x => `${x.stage_name || 'بدون مرحلة'} (شعبة ${x.section_name || 'أ'})`))].join(' ، ')
            : 'لا يوجد طلاب مسجلون في النظام بعد';

        wrap.innerHTML = `<div style="padding:18px; text-align:center; color:#64748b;">
            <p style="margin:0 0 8px 0;">لا يوجد طلاب مسجلون في شعبة (<b>${sectionName}</b>) ${stage ? `للمرحلة (${stage})` : ''} حالياً.</p>
            <p style="font-size:14px; color:#2563eb; margin:0;">💡 القيود المتوفرة حالياً في النظام: <b>${existingInfo}</b></p>
        </div>`;
        return;
    }

    const subList = (subjects && subjects.length > 0) ? [...new Set(subjects.map(s => s.subject_name))] : ['اللغة العربية', 'الرياضيات', 'العلوم', 'اللغة الإنجليزية', 'التربية الإسلامية', 'الاجتماعيات'];

    let html = `<table><thead><tr><th>ت</th><th>اسم الطالب الكامل</th><th>المرحلة</th>`;
    subList.forEach(sub => { html += `<th>${sub}</th>`; });
    html += `<th style="background:#0369a1;">المجموع الكلي</th><th style="background:#15803d;">المعدل النهائي</th></tr></thead><tbody>`;

    students.forEach((st, idx) => {
        let total = 0, count = 0;
        html += `<tr>
            <td>${idx + 1}</td>
            <td style="font-weight:bold; text-align:right; cursor:pointer; color:#2563eb;" onclick="switchAdminTab('students'); loadStudentIntoForm(${st.id});">${st.full_name}</td>
            <td>${st.stage_name || '-'}</td>`;
        
        subList.forEach(sub => {
            const rec = (grades || []).find(g => g.student_id === st.id && g.subject_name === sub);
            const val = rec ? (rec.final_grade > 0 ? rec.final_grade : rec.annual_effort) : '-';
            if (rec && val !== '-') { total += parseFloat(val); count++; }
            html += `<td style="font-weight:bold;">${val}</td>`;
        });

        const avg = count > 0 ? (total / count).toFixed(2) + '%' : '-';
        html += `<td style="background:#e0f2fe; font-weight:bold; color:#0369a1;">${total > 0 ? total.toFixed(1) : '-'}</td>
                 <td style="background:#dcfce7; font-weight:bold; color:#15803d;">${avg}</td></tr>`;
    });

    html += `</tbody></table>`;
    wrap.innerHTML = html;
}

// =========================================================================
// 3. نافذة المدرسين والملاك (البحث + الإضافة والتعديل والحذف + البطاقات)
// =========================================================================

function resetTeacherFormForNew() {
    document.getElementById('editingTeacherId').value = '';
    document.getElementById('teacherFormHeader').innerText = '➕ إضافة أستاذ / مدرس جديد للملاك';
    document.getElementById('btnSaveTeacher').innerText = 'حفظ بيانات الأستاذ والانتقال للقيد التالي ⏭️';
    ['tcName', 'tcSpec', 'tcSubject', 'tcLessons', 'tcStage', 'tcAddress', 'tcUser', 'tcPass', 'fileTcPhoto'].forEach(id => {
        document.getElementById(id).value = '';
    });
    document.getElementById('tcName').focus();
}

async function saveTeacher() {
    if (!db) return;
    const full_name = document.getElementById('tcName').value.trim();
    if (!full_name) return showAlert('يرجى كتابة اسم الأستاذ', true);

    const btn = document.getElementById('btnSaveTeacher');
    const editId = document.getElementById('editingTeacherId').value;
    btn.disabled = true; btn.innerText = 'جاري الحفظ... ⏳';

    const teacher_photo = await uploadDoc('fileTcPhoto');
    const payload = {
        full_name,
        specialization: document.getElementById('tcSpec').value.trim(),
        assigned_subject: document.getElementById('tcSubject').value.trim(),
        weekly_lessons: parseInt(document.getElementById('tcLessons').value) || 0,
        assigned_stage: document.getElementById('tcStage').value.trim(),
        assigned_section: document.getElementById('tcSection').value,
        degree: document.getElementById('tcDegree').value,
        marital_status: document.getElementById('tcMarital').value,
        address: document.getElementById('tcAddress').value.trim(),
        username: document.getElementById('tcUser').value.trim() || null,
        password: document.getElementById('tcPass').value.trim() || null
    };
    if (teacher_photo) payload.teacher_photo = teacher_photo;

    let error = null;
    if (editId) {
        const res = await db.from('teachers').update(payload).eq('id', editId);
        error = res.error;
    } else {
        const res = await db.from('teachers').insert([payload]);
        error = res.error;
    }

    btn.disabled = false;
    if (error) {
        btn.innerText = editId ? 'حفظ التعديلات ✅' : 'حفظ بيانات الأستاذ والانتقال للقيد التالي ⏭️';
        return showAlert('خطأ: ' + error.message, true);
    }

    resetTeacherFormForNew();
    showAlert(editId ? '✅ تم تحديث بيانات الأستاذ بنجاح!' : '✅ تم حفظ بيانات الأستاذ بنجاح!');
    loadTeachersCards();
}

async function editTeacherRecord(teacherId) {
    const t = cachedTeachersList.find(item => item.id === teacherId);
    if (!t) return;

    document.getElementById('editingTeacherId').value = t.id;
    document.getElementById('teacherFormHeader').innerText = `✏️ تعديل بيانات الأستاذ: ${t.full_name}`;
    document.getElementById('btnSaveTeacher').innerText = 'حفظ التعديلات على الأستاذ ✅';

    document.getElementById('tcName').value = t.full_name || '';
    document.getElementById('tcSpec').value = t.specialization || '';
    document.getElementById('tcSubject').value = t.assigned_subject || '';
    document.getElementById('tcLessons').value = t.weekly_lessons || '';
    document.getElementById('tcStage').value = t.assigned_stage || '';
    document.getElementById('tcSection').value = t.assigned_section || 'أ';
    document.getElementById('tcDegree').value = t.degree || 'بكالوريوس';
    document.getElementById('tcMarital').value = t.marital_status || 'متزوج';
    document.getElementById('tcAddress').value = t.address || '';
    document.getElementById('tcUser').value = t.username || '';
    document.getElementById('tcPass').value = t.password || '';

    document.getElementById('teacherFormContainer').scrollIntoView({ behavior: 'smooth' });
    showAlert(`تم جلب بيانات (${t.full_name}) للتعديل`);
}

async function deleteTeacherRecord(teacherId, teacherName) {
    if (!db) return;
    if (!confirm(`هل أنت متأكد من حذف قيد الأستاذ (${teacherName})؟`)) return;
    await db.from('teachers').delete().eq('id', teacherId);
    showAlert('تم حذف قيد الأستاذ بنجاح');
    loadTeachersCards();
}

function filterTeachersLive() {
    const q = document.getElementById('searchTeacherInput').value.trim().toLowerCase();
    if (!q) return renderTeachersGrid(cachedTeachersList);
    const filtered = cachedTeachersList.filter(t => 
        (t.full_name && t.full_name.toLowerCase().includes(q)) ||
        (t.assigned_subject && t.assigned_subject.toLowerCase().includes(q)) ||
        (t.specialization && t.specialization.toLowerCase().includes(q))
    );
    renderTeachersGrid(filtered);
}

async function loadTeachersCards() {
    if (!db) return;
    const { data: teachers } = await db.from('teachers').select('*').order('id', { ascending: false });
    cachedTeachersList = teachers || [];
    renderTeachersGrid(cachedTeachersList);
}

function renderTeachersGrid(list) {
    const grid = document.getElementById('printableStaffList');
    if (!list || list.length === 0) {
        grid.innerHTML = '<p style="color:#64748b;">لا توجد نتائج مطابقة للبحث في الملاك.</p>';
        return;
    }

    grid.innerHTML = list.map(t => `
        <div class="teacher-card">
            <div class="teacher-card-top">
                <div style="flex:1;">
                    <h4 style="margin:0 0 6px 0; font-size:18px; color:#0f172a;">👨‍🏫 ${t.full_name}</h4>
                    <span style="font-size:14px; color:#2563eb; font-weight:bold;">${t.degree || ''}</span>
                </div>
                <img src="${t.teacher_photo || defaultPhotoSVG}" class="teacher-avatar-left" alt="صورة الأستاذ">
            </div>
            <div style="margin-top:10px; border-top:1px solid #e2e8f0; padding-top:8px; font-size:15px; line-height:1.7;">
                <div><b>🎓 الاختصاص:</b> ${t.specialization || '-'}</div>
                <div><b>📚 المادة التي يدرسها:</b> ${t.assigned_subject || '-'}</div>
                <div><b>⏱️ عدد الحصص الأسبوعية:</b> ${t.weekly_lessons || 0} حصة</div>
                <div><b>🏫 المرحلة والشعبة:</b> ${t.assigned_stage || '-'} / شعبة (${t.assigned_section || 'أ'})</div>
                <div><b>🏠 السكن والهاتف:</b> ${t.address || '-'}</div>
                <div class="no-print" style="color:#16a34a; font-size:14px;"><b>🔑 اليوزر:</b> ${t.username || '-'} | <b>الباسورد:</b> ${t.password || '-'}</div>
            </div>
            <div class="no-print" style="display:flex; gap:8px; margin-top:10px; border-top:1px dashed #cbd5e1; padding-top:8px;">
                <button type="button" class="btn-sm" style="flex:1; background:#2563eb;" onclick="editTeacherRecord(${t.id})">✏️ تعديل البيانات</button>
                <button type="button" class="btn-sm" style="background:#dc2626;" onclick="deleteTeacherRecord(${t.id}, '${t.full_name}')">🗑️ حذف</button>
            </div>
        </div>
    `).join('');
}

// =========================================================================
// 4. نافذة الإحصاء والسجلات والنتائج
// =========================================================================

async function loadSchoolStatistics() {
    if (!db) return;
    const stageFilter = document.getElementById('statsStageFilter').value.trim();

    let stQuery = db.from('students').select('*').order('full_name');
    if (stageFilter) stQuery = stQuery.ilike('stage_name', `%${stageFilter}%`);
    const { data: students } = await stQuery;
    const allStudents = students || [];

    const { data: grades } = await db.from('grades_summary').select('*').eq('is_exported', true);
    const allGrades = grades || [];

    const sections = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح', 'ط', 'ي'];
    let secRowHtml = '<tr><th>العدد</th>';
    sections.forEach(sec => {
        const cnt = allStudents.filter(s => (s.section_name || 'أ') === sec).length;
        secRowHtml += `<td><b>${cnt}</b></td>`;
    });
    secRowHtml += `<td style="background:#e0f2fe;"><b>${allStudents.length}</b></td></tr>`;
    document.getElementById('statsSectionsCountBody').innerHTML = secRowHtml;

    let distinguished = 0, passed = 0, supplement = 0, failed = 0;
    let regRows = '';

    allStudents.forEach((st, idx) => {
        const stGrades = allGrades.filter(g => g.student_id === st.id);
        let total = 0, count = 0, failSubjects = 0;
        stGrades.forEach(g => {
            const val = g.final_grade > 0 ? parseFloat(g.final_grade) : parseFloat(g.annual_effort);
            if (val > 0) {
                total += val; count++;
                if (val < 50) failSubjects++;
            }
        });

        const avg = count > 0 ? parseFloat((total / count).toFixed(2)) : 0;
        let statusLabel = 'بانتظار الدرجات';
        let statusColor = '#64748b';

        if (count > 0) {
            if (failSubjects === 0) {
                if (avg >= 90) { distinguished++; statusLabel = 'ناجح ومتميز 🌟'; statusColor = '#0284c7'; }
                else { passed++; statusLabel = 'ناجح ✅'; statusColor = '#16a34a'; }
            } else if (failSubjects <= 2) {
                supplement++; statusLabel = `مكمل بـ (${failSubjects}) ⚠️`; statusColor = '#ea580c';
            } else {
                failed++; statusLabel = 'راسب ❌'; statusColor = '#dc2626';
            }
        }

        regRows += `<tr>
            <td>${idx + 1}</td>
            <td style="text-align:right; font-weight:bold;">${st.full_name}</td>
            <td>${st.stage_name || '-'}</td>
            <td>شعبة (${st.section_name || 'أ'})</td>
            <td><b>${count > 0 ? total.toFixed(1) : '-'}</b></td>
            <td><b>${count > 0 ? avg + '%' : '-'}</b></td>
            <td style="color:${statusColor}; font-weight:bold;">${statusLabel}</td>
        </tr>`;
    });

    document.getElementById('statTotalStudents').innerText = allStudents.length;
    document.getElementById('statDistinguished').innerText = distinguished;
    document.getElementById('statPassed').innerText = passed;
    document.getElementById('statSupplement').innerText = supplement;
    document.getElementById('statFailed').innerText = failed;

    document.getElementById('statsFinalRegisterWrap').innerHTML = `
        <table>
            <thead><tr><th>ت</th><th>اسم الطالب الكامل</th><th>المرحلة</th><th>الشعبة</th><th>المجموع الكلي</th><th>المعدل النهائي</th><th>النتيجة النهائية</th></tr></thead>
            <tbody>${regRows || '<tr><td colspan="7">لا توجد بيانات مسجلة</td></tr>'}</tbody>
        </table>
    `;
}

// --- لوحة الضبط والمواد ---
async function saveSubject() {
    if (!db) return;
    const subject_name = document.getElementById('subName').value.trim();
    if (!subject_name) return showAlert('يرجى كتابة اسم المادة', true);
    await db.from('subjects').insert([{
        subject_name,
        stage_name: document.getElementById('subStage').value.trim(),
        teacher_name: document.getElementById('subTeacher').value.trim()
    }]);
    ['subName', 'subStage', 'subTeacher'].forEach(id => document.getElementById(id).value = '');
    showAlert('✅ تمت إضافة المادة بنجاح');
    loadSubjects();
}

async function loadSubjects() {
    if (!db) return;
    const { data } = await db.from('subjects').select('*').order('id', { ascending: false });
    document.getElementById('subjectsList').innerHTML = `<table><thead><tr><th>المادة</th><th>المرحلة</th><th>المدرس</th></tr></thead><tbody>` +
        (data || []).map(s => `<tr><td>${s.subject_name}</td><td>${s.stage_name || '-'}</td><td>${s.teacher_name || '-'}</td></tr>`).join('') + `</tbody></table>`;
}

async function loadSettingsData() {
    if (!db) return;
    const { data: adm } = await db.from('admin_settings').select('*').eq('id', 1).single();
    if (adm) {
        document.getElementById('setSchoolName').value = adm.school_name || '';
        document.getElementById('setAdminUser').value = adm.admin_username || 'admin';
        document.getElementById('setAdminPass').value = adm.admin_password || '123456';
    }
}

async function saveAdminSettings() {
    if (!db) return;
    const school_name = document.getElementById('setSchoolName').value.trim();
    const admin_username = document.getElementById('setAdminUser').value.trim();
    const admin_password = document.getElementById('setAdminPass').value.trim();
    const logoUrl = await uploadDoc('fileSchoolLogo');
    const updateData = { school_name, admin_username, admin_password };
    if (logoUrl) updateData.school_logo = logoUrl;
    await db.from('admin_settings').update(updateData).eq('id', 1);
    showAlert('تم حفظ الإعدادات بنجاح ✅');
    loadSchoolBranding();
}

// =========================================================================
// بوابة الأساتذة وبوابة أولياء الأمور
// =========================================================================

async function renderTeacherSectionTable() {
    if (!db || !loggedTeacher) return;
    const selectedSection = document.getElementById('teacherViewSectionSelect').value;
    const stage = loggedTeacher.assigned_stage || '';
    const mySubject = loggedTeacher.assigned_subject || '';

    let stQuery = db.from('students').select('*').eq('section_name', selectedSection).order('full_name');
    if (stage) stQuery = stQuery.ilike('stage_name', `%${stage}%`);
    const { data: students } = await stQuery;

    const { data: myGrades } = await db.from('grades_summary').select('*').eq('teacher_name', loggedTeacher.full_name).eq('subject_name', mySubject).eq('section_name', selectedSection);
    const wrap = document.getElementById('teacherSectionTableWrap');
    if (!students || students.length === 0) {
        wrap.innerHTML = `<p style="padding:15px; text-align:center; color:#64748b;">لا يوجد طلاب في شعبة (${selectedSection}) حالياً.</p>`;
        return;
    }

    let html = `<table><thead><tr><th>ت</th><th>اسم الطالب</th><th>شهر1 ف1</th><th>شهر2 ف1</th><th>نصف السنة</th><th>شهر1 ف2</th><th>شهر2 ف2</th><th>السعي (${mySubject})</th><th>آخر السنة</th><th>الحالة</th></tr></thead><tbody>`;
    students.forEach((st, idx) => {
        const g = (myGrades || []).find(item => item.student_id === st.id);
        html += `<tr><td>${idx + 1}</td><td style="font-weight:bold; color:#2563eb; cursor:pointer;" onclick="openTeacherStudentPopup(${st.id})">${st.full_name}</td>
            <td>${g ? g.m1_t1 : '-'}</td><td>${g ? g.m2_t1 : '-'}</td><td>${g ? g.mid_year : '-'}</td><td>${g ? g.m1_t2 : '-'}</td><td>${g ? g.m2_t2 : '-'}</td>
            <td style="background:#e0f2fe; font-weight:bold;">${g ? g.annual_effort : '-'}</td><td>${g && g.final_exam > 0 ? g.final_exam : '-'}</td>
            <td>${g ? (g.is_exported ? 'مُصدّرة ✅' : 'مسودة ⏳') : '-'}</td></tr>`;
    });
    wrap.innerHTML = html + `</tbody></table>`;
}

async function openTeacherStudentPopup(studentId) {
    if (!db || !loggedTeacher) return;
    document.getElementById('teacherStudentModal').style.display = 'block';
    const { data: s } = await db.from('students').select('*').eq('id', studentId).single();
    const { data: g } = await db.from('grades_summary').select('*').eq('student_id', studentId).eq('teacher_name', loggedTeacher.full_name).eq('subject_name', loggedTeacher.assigned_subject).maybeSingle();
    document.getElementById('teacherModalBody').innerHTML = `
        <h4>${s.full_name} — شعبة (${s.section_name || 'أ'})</h4>
        <div class="table-wrap"><table><thead><tr><th>شهر1 ف1</th><th>شهر2 ف1</th><th>نصف السنة</th><th>شهر1 ف2</th><th>شهر2 ف2</th><th>السعي</th><th>آخر السنة</th></tr></thead>
        <tbody>${g ? `<tr><td>${g.m1_t1}</td><td>${g.m2_t1}</td><td>${g.mid_year}</td><td>${g.m1_t2}</td><td>${g.m2_t2}</td><td><b>${g.annual_effort}</b></td><td>${g.final_exam || '-'}</td></tr>` : '<tr><td colspan="7">لا توجد درجات</td></tr>'}</tbody></table></div>`;
}

async function loadTeacherStudents() {
    if (!db || !loggedTeacher) return;
    const selectedSection = document.getElementById('teacherViewSectionSelect').value || loggedTeacher.assigned_section || 'أ';
    let query = db.from('students').select('*').eq('section_name', selectedSection);
    if (loggedTeacher.assigned_stage) query = query.ilike('stage_name', `%${loggedTeacher.assigned_stage}%`);
    const { data } = await query;
    const students = data || [];
    document.getElementById('tSelectStudent').innerHTML = students.map(s => `<option value="${s.id}" data-name="${s.full_name}">${s.full_name}</option>`).join('');
    document.getElementById('teacherAttList').innerHTML = students.map(s => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:8px; border-bottom:1px solid #e2e8f0;">
            <span>${s.full_name}</span>
            <div>
                <button type="button" onclick="markAtt(${s.id}, '${s.full_name}', 'حاضر')" class="btn-sm" style="background:#16a34a;">حاضر</button>
                <button type="button" onclick="markAtt(${s.id}, '${s.full_name}', 'غائب')" class="btn-sm" style="background:#dc2626;">غائب</button>
            </div>
        </div>`).join('');
}

async function markAtt(student_id, student_name, status) {
    if (!db) return;
    const selectedSection = document.getElementById('teacherViewSectionSelect').value || 'أ';
    await db.from('attendance').insert([{ student_id, student_name, stage_name: loggedTeacher.assigned_stage, section_name: selectedSection, subject_name: loggedTeacher.assigned_subject, teacher_name: loggedTeacher.full_name, status }]);
    showAlert(`تم تسجيل (${status}) للطالب ${student_name}`);
}

async function saveTeacherDraftGrade() {
    if (!db) return;
    const sel = document.getElementById('tSelectStudent');
    if (!sel.value) return showAlert('اختر طالباً أولاً', true);
    const selectedSection = document.getElementById('teacherViewSectionSelect').value || 'أ';
    const student_id = sel.value, student_name = sel.options[sel.selectedIndex].dataset.name;
    const m1_t1 = parseFloat(document.getElementById('gM1T1').value) || 0, m2_t1 = parseFloat(document.getElementById('gM2T1').value) || 0;
    const t1_avg = parseFloat(((m1_t1 + m2_t1) / 2).toFixed(1)), mid_year = parseFloat(document.getElementById('gMid').value) || 0;
    const m1_t2 = parseFloat(document.getElementById('gM1T2').value) || 0, m2_t2 = parseFloat(document.getElementById('gM2T2').value) || 0;
    const t2_avg = parseFloat(((m1_t2 + m2_t2) / 2).toFixed(1));
    const annual_effort = parseFloat(((t1_avg + mid_year + t2_avg) / 3).toFixed(1));
    const final_exam = parseFloat(document.getElementById('gFinal').value) || 0;
    const final_grade = final_exam > 0 ? Math.round((annual_effort + final_exam) / 2) : 0;

    await db.from('grades_summary').delete().eq('student_id', student_id).eq('subject_name', loggedTeacher.assigned_subject).eq('teacher_name', loggedTeacher.full_name);
    await db.from('grades_summary').insert([{ student_id, student_name, stage_name: loggedTeacher.assigned_stage, section_name: selectedSection, subject_name: loggedTeacher.assigned_subject, teacher_name: loggedTeacher.full_name, m1_t1, m2_t1, t1_avg, mid_year, m1_t2, m2_t2, t2_avg, annual_effort, final_exam, final_grade, is_exported: false }]);
    ['gM1T1', 'gM2T1', 'gMid', 'gM1T2', 'gM2T2', 'gFinal'].forEach(id => document.getElementById(id).value = 0);
    if (sel.selectedIndex + 1 < sel.options.length) sel.selectedIndex += 1;
    showAlert('✅ تم حفظ درجات الطالب والانتقال للطالب التالي!');
}

async function exportGradesToMaster() {
    if (!db) return;
    await db.from('grades_summary').update({ is_exported: true }).eq('teacher_name', loggedTeacher.full_name).eq('is_exported', false);
    showAlert('✅ تم تصدير الدرجات بنجاح إلى السجل النهائي للنتائج! 🚀');
    renderTeacherSectionTable();
}

async function loadParentView() {
    if (!db) return;
    const s = loggedStudent;
    document.getElementById('parentStudentInfo').innerHTML = `<strong>اسم الطالب:</strong> ${s.full_name} | <strong>المرحلة:</strong> ${s.stage_name || '-'} | <strong>الشعبة:</strong> (${s.section_name || 'أ'})`;
    const { data: grades } = await db.from('grades_summary').select('*').eq('student_id', s.id).eq('is_exported', true);
    let grandTotal = 0, count = 0, failed = 0;
    document.getElementById('parentGradesBody').innerHTML = (grades || []).map(g => {
        const val = g.final_grade > 0 ? parseFloat(g.final_grade) : parseFloat(g.annual_effort);
        grandTotal += val; count++; if (val < 50) failed++;
        return `<tr><td><b>${g.subject_name}</b></td><td>${g.m1_t1}</td><td>${g.m2_t1}</td><td><b>${g.t1_avg}</b></td><td>${g.mid_year}</td><td>${g.m1_t2}</td><td>${g.m2_t2}</td><td><b>${g.t2_avg}</b></td><td><b>${g.annual_effort}</b></td><td>${g.final_exam || '-'}</td><td><b>${g.final_grade || '-'}</b></td></tr>`;
    }).join('') || '<tr><td colspan="11">لا توجد درجات معتمدة بعد</td></tr>';
    const avg = count > 0 ? (grandTotal / count).toFixed(2) : 0;
    document.getElementById('parentCardSummary').innerText = `المجموع الكلي: ${grandTotal.toFixed(1)} | المعدل العام: ${avg}% | النتيجة: ${count === 0 ? '-' : (failed === 0 ? 'ناجح ✅' : `مكمل بـ (${failed}) ⚠️`)}`;

    const { data: att } = await db.from('attendance').select('*').eq('student_id', s.id).order('att_date', { ascending: false });
    const records = att || [];
    document.getElementById('parentAttSummary').innerHTML = `<span class="badge-present">✅ الحضور: ${records.filter(a => a.status === 'حاضر').length}</span> <span class="badge-absent">❌ الغياب: ${records.filter(a => a.status === 'غائب').length}</span>`;
    document.getElementById('parentAttBody').innerHTML = records.map(a => `<tr><td>${a.att_date}</td><td>${a.subject_name || '-'}</td><td><b>${a.status}</b></td></tr>`).join('') || '<tr><td colspan="3">لا توجد سجلات حضور</td></tr>';
}
