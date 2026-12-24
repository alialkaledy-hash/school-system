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

const defaultPhotoSVG = "data:image/svg+xml,%3Csvg xmlns='http://w3.org' width='140' height='155'%3E%3Crect width='100%25' height='100%25' fill='%23e2e8f0'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%2364748b' font-size='14'%3Eصورة شخصية%3C/text%3E%3C/svg%3E";
const allSectionsList = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح', 'ط', 'ي'];
let currentSection = 'أ';
let cachedSubjects = [];
let cachedTeachers = [];

(function initSupabase() {
    const s = document.createElement('script');
    s.src = proto + 'cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
    s.onload = async function() {
        db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        await fetchSubjects();
        renderStudentGradesGrid([]);
    };
    document.head.appendChild(s);
})();

function showAlert(msg, isErr = false) {
    const box = document.getElementById('alertBox');
    box.style.display = 'block';
    box.style.background = isErr ? '#dc2626' : '#16a34a';
    box.style.color = '#ffffff';
    box.innerText = msg;
    setTimeout(() => { box.style.display = 'none'; }, 3500);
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

function switchTab(tabName) {
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('sec-' + tabName).classList.add('active');
    document.getElementById('tab-' + tabName).classList.add('active');

    if (tabName === 'students') renderStudentGradesGrid([]);
    if (tabName === 'sections') loadSectionsDashboard();
    if (tabName === 'teachers') loadTeachersList();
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

async function fetchSubjects() {
    if (!db) return [];
    const { data } = await db.from('subjects').select('*').order('id');
    cachedSubjects = data || [];
    return cachedSubjects;
}

// =========================================================================
// الواجهة 1: ملف الطالب والإدخال والبحث المباشر
// =========================================================================

async function searchStudentsLive() {
    if (!db) return;
    const q = document.getElementById('searchStudentInput').value.trim();
    const drop = document.getElementById('searchStudentDropdown');
    if (!q) { drop.innerHTML = ''; return; }

    const { data } = await db.from('students').select('*').ilike('full_name', `%${q}%`).limit(8);
    if (!data || data.length === 0) {
        drop.innerHTML = '<p style="color:#64748b; font-size:14px; margin:6px 0 0 0;">لا يوجد طالب بهذا الاسم (أدخل بياناته بالأسفل لحفظه).</p>';
        return;
    }

    drop.innerHTML = data.map(s => `
        <div style="background:#fff; border:1px solid #93c5fd; padding:8px 12px; border-radius:8px; margin-top:6px; display:flex; justify-content:space-between; align-items:center; cursor:pointer;" onclick="loadStudentToForm(${s.id})">
            <span>👤 <b>${s.full_name}</b> (${s.stage_name || '-'} / شعبة ${s.section_name || 'أ'})</span>
            <span style="color:#2563eb; font-weight:bold; font-size:14px;">اضغط لعرض وتعديل ملفه ⬅️</span>
        </div>
    `).join('');
}

function resetStudentForm() {
    document.getElementById('editingStudentId').value = '';
    document.getElementById('studentFormHeader').innerText = '📋 استمارة معلومات ودرجات الطالب';
    ['stName', 'stAge', 'stPhone', 'stAddress', 'stNotes', 'fileStPhoto', 'searchStudentInput'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('stPresentDays').value = 0;
    document.getElementById('stAbsentDays').value = 0;
    document.getElementById('searchStudentDropdown').innerHTML = '';
    document.getElementById('stPhotoPreview').src = defaultPhotoSVG;
    renderStudentGradesGrid([]);
    document.getElementById('stName').focus();
}

async function loadStudentToForm(studentId) {
    if (!db) return;
    document.getElementById('searchStudentDropdown').innerHTML = '';
    const { data: s } = await db.from('students').select('*').eq('id', studentId).single();
    if (!s) return;

    document.getElementById('editingStudentId').value = s.id;
    document.getElementById('studentFormHeader').innerText = `📋 ملف الطالب: ${s.full_name}`;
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
    document.getElementById('stPresentDays').value = s.present_days || 0;
    document.getElementById('stAbsentDays').value = s.absent_days || 0;
    document.getElementById('stNotes').value = s.notes || '';
    document.getElementById('stPhotoPreview').src = s.student_photo || defaultPhotoSVG;

    const { data: grades } = await db.from('student_grades').select('*').eq('student_id', s.id);
    await fetchSubjects();
    renderStudentGradesGrid(grades || []);
    showAlert(`تم استدعاء ملف الطالب (${s.full_name}) بنجاح`);
}

function renderStudentGradesGrid(existingGrades = []) {
    const subs = cachedSubjects.length > 0 ? cachedSubjects : [
        { subject_name: 'التربية الإسلامية' }, { subject_name: 'اللغة العربية' },
        { subject_name: 'اللغة الإنجليزية' }, { subject_name: 'الرياضيات' },
        { subject_name: 'العلوم' }, { subject_name: 'الاجتماعيات' }
    ];

    const tbody = document.getElementById('studentSubjectsGradesBody');
    tbody.innerHTML = subs.map(sub => {
        const g = existingGrades.find(item => item.subject_name === sub.subject_name) || {};
        return `<tr data-subject="${sub.subject_name}">
            <td style="font-weight:bold; background:#f8fafc;">${sub.subject_name}</td>
            <td><input type="text" inputmode="decimal" class="grade-input-cell g-m1t1" value="${g.m1_t1 || ''}" oninput="recalcStudentRow(this)"></td>
            <td><input type="text" inputmode="decimal" class="grade-input-cell g-m2t1" value="${g.m2_t1 || ''}" oninput="recalcStudentRow(this)"></td>
            <td class="g-t1avg" style="font-weight:bold;">${g.t1_avg || '-'}</td>
            <td><input type="text" inputmode="decimal" class="grade-input-cell g-mid" value="${g.mid_year || ''}" oninput="recalcStudentRow(this)"></td>
            <td><input type="text" inputmode="decimal" class="grade-input-cell g-m1t2" value="${g.m1_t2 || ''}" oninput="recalcStudentRow(this)"></td>
            <td><input type="text" inputmode="decimal" class="grade-input-cell g-m2t2" value="${g.m2_t2 || ''}" oninput="recalcStudentRow(this)"></td>
            <td class="g-t2avg" style="font-weight:bold;">${g.t2_avg || '-'}</td>
            <td class="g-effort" style="background:#e0f2fe; font-weight:bold; color:#0369a1;">${g.annual_effort || '-'}</td>
            <td><input type="text" inputmode="decimal" class="grade-input-cell g-final" value="${g.final_exam || ''}" oninput="recalcStudentRow(this)"></td>
            <td class="g-fingrade" style="background:#dcfce7; font-weight:bold; color:#15803d;">${g.final_grade || '-'}</td>
        </tr>`;
    }).join('');
    recalcStudentTotal();
}

    const subs = cachedSubjects.length > 0 ? cachedSubjects : [
        { subject_name: 'التربية الإسلامية' }, { subject_name: 'اللغة العربية' },
        { subject_name: 'اللغة الإنجليزية' }, { subject_name: 'الرياضيات' },
        { subject_name: 'العلوم' }, { subject_name: 'الاجتماعيات' }
    ];

    const tbody = document.getElementById('studentSubjectsGradesBody');
    tbody.innerHTML = subs.map(sub => {
        const g = existingGrades.find(item => item.subject_name === sub.subject_name) || {};
        return `<tr data-subject="${sub.subject_name}">
            <td style="font-weight:bold; background:#f8fafc;">${sub.subject_name}</td>
            <td><input type="number" class="grade-input-cell g-m1t1" value="${g.m1_t1 || ''}" oninput="recalcStudentRow(this)"></td>
            <td><input type="number" class="grade-input-cell g-m2t1" value="${g.m2_t1 || ''}" oninput="recalcStudentRow(this)"></td>
            <td class="g-t1avg" style="font-weight:bold;">${g.t1_avg || '-'}</td>
            <td><input type="number" class="grade-input-cell g-mid" value="${g.mid_year || ''}" oninput="recalcStudentRow(this)"></td>
            <td><input type="number" class="grade-input-cell g-m1t2" value="${g.m1_t2 || ''}" oninput="recalcStudentRow(this)"></td>
            <td><input type="number" class="grade-input-cell g-m2t2" value="${g.m2_t2 || ''}" oninput="recalcStudentRow(this)"></td>
            <td class="g-t2avg" style="font-weight:bold;">${g.t2_avg || '-'}</td>
            <td class="g-effort" style="background:#e0f2fe; font-weight:bold; color:#0369a1;">${g.annual_effort || '-'}</td>
            <td><input type="number" class="grade-input-cell g-final" value="${g.final_exam || ''}" oninput="recalcStudentRow(this)"></td>
            <td class="g-fingrade" style="background:#dcfce7; font-weight:bold; color:#15803d;">${g.final_grade || '-'}</td>
        </tr>`;
    }).join('');
    recalcStudentTotal();
}

function recalcStudentRow(el) {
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
    document.getElementById('stFinalAvgBadge').innerText = `المجموع: ${total.toFixed(1)} | المعدل: ${avg}%`;
}

async function saveStudentAndGrades() {
    if (!db) return showAlert('جاري الاتصال بقاعدة البيانات...', true);
    const full_name = document.getElementById('stName').value.trim();
    if (!full_name) return showAlert('يرجى كتابة اسم الطالب أولاً!', true);

    const btn = document.getElementById('btnSaveStudent');
    btn.disabled = true; btn.innerText = 'جاري الحفظ... ⏳';

    const editId = document.getElementById('editingStudentId').value;
    const photoUrl = await uploadPhoto('fileStPhoto');

    const payload = {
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
        present_days: parseInt(document.getElementById('stPresentDays').value) || 0,
        absent_days: parseInt(document.getElementById('stAbsentDays').value) || 0,
        notes: document.getElementById('stNotes').value.trim()
    };
    if (photoUrl) payload.student_photo = photoUrl;

    let studentId = editId;
    if (editId) {
        const { error } = await db.from('students').update(payload).eq('id', editId);
        if (error) { btn.disabled = false; return showAlert('خطأ: ' + error.message, true); }
    } else {
        const { data, error } = await db.from('students').insert([payload]).select().single();
        if (error) { btn.disabled = false; return showAlert('خطأ: ' + error.message, true); }
        studentId = data.id;
    }

    // حفظ درجات المواد
    await db.from('student_grades').delete().eq('student_id', studentId);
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
            gradesToInsert.push({ student_id: studentId, subject_name: sub, m1_t1, m2_t1, t1_avg, mid_year, m1_t2, m2_t2, t2_avg, annual_effort, final_exam, final_grade });
        }
    });

    if (gradesToInsert.length > 0) await db.from('student_grades').insert(gradesToInsert);

    btn.disabled = false;
    btn.innerText = 'حفظ معلومات ودرجات الطالب والانتقال للقيد التالي ⏭️';
    resetStudentForm();
    showAlert('✅ تم حفظ معلومات ودرجات الطالب بنجاح! جاهز للقيد التالي');
}

// =========================================================================
// الواجهة 2: نافذة الشُعب (تظهر عدد الطلاب + الجدول + إضافة وحذف مادة)
// =========================================================================

async function loadSectionsDashboard() {
    if (!db) return;
    await fetchSubjects();
    const { data: allStudents } = await db.from('students').select('*').order('full_name');
    const studentsList = allStudents || [];

    // رسم أزرار الشُعب العشر مع عدد الطلاب في كل شعبة
    const bar = document.getElementById('sectionsButtonsBar');
    bar.innerHTML = allSectionsList.map(sec => {
        const count = studentsList.filter(s => (s.section_name || 'أ') === sec).length;
        const activeClass = sec === currentSection ? 'active' : '';
        return `<button type="button" class="sec-pill ${activeClass}" onclick="selectSection('${sec}')">شعبة ${sec} (${count})</button>`;
    }).join('');

    renderSectionTable(currentSection, studentsList);
}

async function selectSection(secName) {
    currentSection = secName;
    await loadSectionsDashboard();
}

async function renderSectionTable(secName, preloadedStudents = null) {
    if (!db) return;
    const students = preloadedStudents 
        ? preloadedStudents.filter(s => (s.section_name || 'أ') === secName)
        : (await db.from('students').select('*').eq('section_name', secName).order('full_name')).data || [];

    document.getElementById('sectionSheetTitle').innerText = `📋 سجل درجات — شعبة (${secName})`;
    document.getElementById('sectionStudentCountBadge').innerText = `عدد الطلاب في الشعبة: ${students.length}`;

    const { data: allGrades } = await db.from('student_grades').select('*');
    const gradesList = allGrades || [];

    const wrap = document.getElementById('sectionExcelTableWrap');
    let html = `<table><thead><tr><th>ت</th><th>اسم الطالب الكامل</th><th>المرحلة</th>`;
    
    // أعمدة المواد مع زر حذف (✖) لكل مادة
    cachedSubjects.forEach(sub => {
        html += `<th>${sub.subject_name} <button type="button" class="no-print" onclick="deleteSubject(${sub.id}, '${sub.subject_name}')" title="حذف المادة" style="background:#dc2626; color:#fff; border:none; border-radius:4px; padding:1px 5px; margin-right:4px; cursor:pointer; font-size:12px;">✖</button></th>`;
    });
    html += `<th style="background:#0369a1;">المجموع الكلي</th><th style="background:#15803d;">المعدل النهائي</th></tr></thead><tbody>`;

    if (students.length === 0) {
        html += `<tr><td colspan="${cachedSubjects.length + 5}" style="padding:20px; color:#64748b;">لا يوجد طلاب مسجلون في شعبة (${secName}) حالياً.</td></tr>`;
    } else {
        students.forEach((st, idx) => {
            let total = 0, count = 0;
            html += `<tr>
                <td>${idx + 1}</td>
                <td style="font-weight:bold; text-align:right; color:#2563eb; cursor:pointer;" onclick="switchTab('students'); loadStudentToForm(${st.id});">${st.full_name}</td>
                <td>${st.stage_name || '-'}</td>`;

            cachedSubjects.forEach(sub => {
                const rec = gradesList.find(g => g.student_id === st.id && g.subject_name === sub.subject_name);
                const val = rec ? (rec.final_grade > 0 ? rec.final_grade : rec.annual_effort) : '-';
                if (rec && val !== '-') { total += parseFloat(val); count++; }
                html += `<td style="font-weight:bold;">${val}</td>`;
            });

            const avg = count > 0 ? (total / count).toFixed(2) + '%' : '-';
            html += `<td style="background:#e0f2fe; font-weight:bold; color:#0369a1;">${total > 0 ? total.toFixed(1) : '-'}</td>
                     <td style="background:#dcfce7; font-weight:bold; color:#15803d;">${avg}</td></tr>`;
        });
    }

    html += `</tbody></table>`;
    wrap.innerHTML = html;
}

async function addNewSubject() {
    if (!db) return;
    const input = document.getElementById('newSubjectNameInput');
    const name = input.value.trim();
    if (!name) return showAlert('اكتب اسم المادة أولاً!', true);

    await db.from('subjects').insert([{ subject_name: name }]);
    input.value = '';
    showAlert(`✅ تمت إضافة مادة (${name}) إلى الجدول بنجاح`);
    await loadSectionsDashboard();
}

async function deleteSubject(subId, subName) {
    if (!db) return;
    if (!confirm(`هل تريد حذف مادة (${subName}) من الجدول؟`)) return;
    await db.from('subjects').delete().eq('id', subId);
    showAlert(`تم حذف مادة (${subName}) من الجدول`);
    await loadSectionsDashboard();
}

// =========================================================================
// الواجهة 3: نافذة المدرسين والملاك (الصورة أعلى اليسار وتحتها الاختصاص والحصص)
// =========================================================================

function resetTeacherForm() {
    document.getElementById('editingTeacherId').value = '';
    document.getElementById('teacherFormHeader').innerText = '➕ إضافة أستاذ / مدرس جديد للملاك';
    document.getElementById('btnSaveTeacher').innerText = 'حفظ بيانات الأستاذ والانتقال للقيد التالي ⏭️';
    ['tcName', 'tcSpec', 'tcSubject', 'tcLessons', 'tcStage', 'tcAddress', 'tcUser', 'tcPass', 'fileTcPhoto'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('tcName').focus();
}

async function saveTeacher() {
    if (!db) return;
    const full_name = document.getElementById('tcName').value.trim();
    if (!full_name) return showAlert('يرجى كتابة اسم الأستاذ!', true);

    const btn = document.getElementById('btnSaveTeacher');
    const editId = document.getElementById('editingTeacherId').value;
    btn.disabled = true; btn.innerText = 'جاري الحفظ... ⏳';

    const photoUrl = await uploadPhoto('fileTcPhoto');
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
    const { data } = await db.from('teachers').select('*').order('id', { ascending: false });
    cachedTeachers = data || [];
    renderTeachersCards(cachedTeachers);
}

function filterTeachersLive() {
    const q = document.getElementById('searchTeacherInput').value.trim().toLowerCase();
    if (!q) return renderTeachersCards(cachedTeachers);
    const filtered = cachedTeachers.filter(t => 
        (t.full_name && t.full_name.toLowerCase().includes(q)) ||
        (t.assigned_subject && t.assigned_subject.toLowerCase().includes(q)) ||
        (t.specialization && t.specialization.toLowerCase().includes(q))
    );
    renderTeachersCards(filtered);
}

function editTeacher(id) {
    const t = cachedTeachers.find(item => item.id === id);
    if (!t) return;
    document.getElementById('editingTeacherId').value = t.id;
    document.getElementById('teacherFormHeader').innerText = `✏️ تعديل بيانات الأستاذ: ${t.full_name}`;
    document.getElementById('btnSaveTeacher').innerText = 'حفظ التعديلات ✅';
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
}

async function deleteTeacher(id, name) {
    if (!db || !confirm(`هل تريد حذف قيد الأستاذ (${name})؟`)) return;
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
                <button type="button" class="btn-sm" style="flex:1; background:#2563eb;" onclick="editTeacher(${t.id})">✏️ تعديل</button>
                <button type="button" class="btn-sm" style="background:#dc2626;" onclick="deleteTeacher(${t.id}, '${t.full_name}')">🗑️ حذف</button>
            </div>
        </div>
    `).join('');
}
