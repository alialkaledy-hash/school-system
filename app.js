// ========================================================
// 1. إعدادات الاتصال وأسماء الجداول
// ========================================================
const SUPABASE_URL = 'ضع_رابط_مشروعك_هنا';
const SUPABASE_KEY = 'ضع_مفتاح_ANON_KEY_هنا';
const STUDENTS_TABLE = 'students';
const TEACHERS_TABLE = 'teachers';
const SUBJECTS_TABLE = 'subjects';

let supabaseClient = null;
let allStudents = [];
let allTeachers = [];
let allSubjects = [];
let allHolidays = JSON.parse(localStorage.getItem('school_holidays') || '[]');
let masterWeeklySchedule = JSON.parse(localStorage.getItem('school_weekly_schedule') || '{}');
let currentActiveTab = 'students-tab';
let selectedAuditStage = null;
let selectedAuditSection = null;

const AVATAR_BOY = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg xmlns='http://w3.org' viewBox='0 0 100 100'><rect width='100' height='100' fill='#dbeafe'/><circle cx='50' cy='38' r='18' fill='#2563eb'/><path d='M20 88 C20 65, 80 65, 80 88' fill='#2563eb'/></svg>");
const AVATAR_GIRL = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg xmlns='http://w3.org' viewBox='0 0 100 100'><rect width='100' height='100' fill='#fce7f3'/><circle cx='50' cy='38' r='18' fill='#db2777'/><path d='M20 88 C20 65, 80 65, 80 88' fill='#db2777'/></svg>");

// ========================================================
// 2. دوال الواجهة والتنقل وحساب العمر والتقديرات العراقية
// ========================================================
function showStatusBanner(msg, isError = false) {
  const bar = document.getElementById('db-status-bar');
  if (!bar) return;
  bar.style.display = 'block';
  bar.style.background = isError ? '#fee2e2' : '#fef3c7';
  bar.style.color = isError ? '#991b1b' : '#92400e';
  bar.innerText = msg;
}

function switchTab(tabId, btnElement) {
  currentActiveTab = tabId;
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  if (btnElement) btnElement.classList.add('active');

  document.querySelectorAll('.tab-section').forEach(sec => sec.classList.remove('active'));
  const rightEl = document.getElementById('right-' + tabId);
  const leftEl = document.getElementById('left-' + tabId);
  if (rightEl) rightEl.classList.add('active');
  if (leftEl) leftEl.classList.add('active');

  if (tabId === 'sections-tab') showStagesOverview();
  if (tabId === 'subjects-tab') renderSubjectsSummary();
  if (tabId === 'teacher-field-tab') renderTeacherField();
}

function switchSubjectSubView(viewName) {
  document.querySelectorAll('.subject-subview').forEach(el => el.style.display = 'none');
  const target = document.getElementById('subview-' + viewName);
  if (target) target.style.display = 'block';
}

function switchTfSubView(viewName) {
  document.querySelectorAll('.tf-subview').forEach(el => el.style.display = 'none');
  const target = document.getElementById('tf-subview-' + viewName);
  if (target) target.style.display = 'block';
  renderTeacherField();
}

function editSchoolName() {
  const displayEl = document.getElementById('school-name-display');
  const current = displayEl.innerText.replace('🏫 ', '').trim();
  const newName = prompt('أدخل اسم المدرسة الجديد:', current);
  if (!newName || !newName.trim()) return;

  const cleanName = newName.trim();
  displayEl.innerText = '🏫 ' + cleanName;
  localStorage.setItem('school_name', cleanName);

  if (supabaseClient) {
    supabaseClient.from('school_settings').upsert({ id: 1, school_name: cleanName }).then(() => {});
  }
}

function calculateAgeFromBirthYear() {
  const birthInput = document.getElementById('student-birth-year');
  const ageInput = document.getElementById('student-age');
  if (!birthInput || !ageInput) return;

  const yearVal = parseInt(birthInput.value);
  const currentYear = new Date().getFullYear();
  if (yearVal && yearVal >= 1990 && yearVal <= currentYear) {
    const age = currentYear - yearVal;
    ageInput.value = `${age} سنة`;
  } else {
    ageInput.value = '';
  }
}

function updateDefaultAvatar(type) {
  const genderEl = document.getElementById(`${type}-gender`);
  const preview = document.getElementById(`${type}-photo-preview`);
  if (!genderEl || !preview) return;
  if (!preview.dataset.customImage) {
    preview.src = (genderEl.value === 'أنثى') ? AVATAR_GIRL : AVATAR_BOY;
  }
}

function previewImage(input, previewId) {
  if (input.files && input.files[0]) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = document.getElementById(previewId);
      img.src = e.target.result;
      img.dataset.customImage = "true";
    };
    reader.readAsDataURL(input.files[0]);
  }
}

function getGradeBadgeFromScore(score) {
  const val = Number(score);
  if (isNaN(val)) return '-';
  if (val < 50) return '<span style="color:#dc2626; font-weight:bold;">مكمل / راسب</span>';
  if (val >= 90) return '<span style="color:#16a34a; font-weight:bold;">امتياز</span>';
  if (val >= 80) return '<span style="color:#0284c7; font-weight:bold;">جيد جداً</span>';
  if (val >= 70) return '<span style="color:#2563eb; font-weight:bold;">جيد</span>';
  if (val >= 60) return '<span style="color:#d97706; font-weight:bold;">متوسط</span>';
  return '<span style="color:#475569; font-weight:bold;">مقبول</span>';
}

function calculateStudentGradeEvaluation(gradesObj) {
  if (!gradesObj || Object.keys(gradesObj).length === 0) return 'لا توجد درجات';
  const values = Object.values(gradesObj).map(Number).filter(n => !isNaN(n));
  if (values.length === 0) return 'لا توجد درجات';

  const hasFail = values.some(v => v < 50);
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  const avgText = `(${avg.toFixed(1)}%)`;

  if (hasFail) return `<span style="color:#dc2626; font-weight:bold;">مكمل / راسب ${avgText}</span>`;
  if (avg >= 90) return `<span style="color:#16a34a; font-weight:bold;">امتياز ${avgText}</span>`;
  if (avg >= 80) return `<span style="color:#0284c7; font-weight:bold;">جيد جداً ${avgText}</span>`;
  if (avg >= 70) return `<span style="color:#2563eb; font-weight:bold;">جيد ${avgText}</span>`;
  if (avg >= 60) return `<span style="color:#d97706; font-weight:bold;">متوسط ${avgText}</span>`;
  return `<span style="color:#475569; font-weight:bold;">مقبول ${avgText}</span>`;
}

// ========================================================
// 3. التهيئة وتحميل البيانات عند فتح الصفحة
// ========================================================
document.addEventListener('DOMContentLoaded', async () => {
  const savedSchool = localStorage.getItem('school_name');
  if (savedSchool) {
    document.getElementById('school-name-display').innerText = '🏫 ' + savedSchool;
  }

  const attDateInput = document.getElementById('tf-attendance-date');
  if (attDateInput) {
    attDateInput.value = new Date().toISOString().split('T')[0];
  }

  updateDefaultAvatar('student');
  updateDefaultAvatar('teacher');
  renderHolidays();

  try {
    if (window.supabase && SUPABASE_URL.startsWith('http')) {
      supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
      await refreshAllData();
    } else {
      showStatusBanner('⚠️ تنبيه: لم يتم إدخال رابط ومفتاح Supabase في ملف app.js بعد. النظام يعمل الآن بالوضع التجريبي المحلي.');
      loadFromLocalFallback();
    }
  } catch (err) {
    showStatusBanner('⚠️ تعذر الاتصال بـ Supabase: ' + err.message, true);
    loadFromLocalFallback();
  }
});

function loadFromLocalFallback() {
  allStudents = JSON.parse(localStorage.getItem('local_students') || '[]');
  allTeachers = JSON.parse(localStorage.getItem('local_teachers') || '[]');
  allSubjects = JSON.parse(localStorage.getItem('local_subjects') || '[]');
  renderAllViews();
}

function saveToLocalFallback() {
  localStorage.setItem('local_students', JSON.stringify(allStudents));
  localStorage.setItem('local_teachers', JSON.stringify(allTeachers));
  localStorage.setItem('local_subjects', JSON.stringify(allSubjects));
}

async function refreshAllData() {
  if (!supabaseClient) {
    saveToLocalFallback();
    renderAllViews();
    return;
  }

  try {
    const [stRes, tcRes, sbRes] = await Promise.all([
      supabaseClient.from(STUDENTS_TABLE).select('*').order('id', { ascending: false }),
      supabaseClient.from(TEACHERS_TABLE).select('*').order('id', { ascending: false }),
      supabaseClient.from(SUBJECTS_TABLE).select('*').order('id', { ascending: true })
    ]);

    if (stRes.error) {
      showStatusBanner(`⚠️ خطأ في قراءة جدول التلاميذ (${STUDENTS_TABLE}): ${stRes.error.message}`, true);
    }

    allStudents = (stRes.data || []).map(s => ({
      ...s,
      full_name: s.full_name || s.name || s.student_name || 'بدون اسم',
      stage: s.stage || s.grade_level || 'الأول',
      section: s.section || s.class_section || 'أ',
      gender: s.gender || 'ذكر',
      birth_year: s.birth_year || '',
      status: s.status || 'مستمر بالدراسة',
      behavior: s.behavior || 'لم يُقيّم بعد',
      notes: s.notes || '',
      detailed_grades: s.detailed_grades || {},
      attendance_log: s.attendance_log || {}
    }));

    allTeachers = (tcRes.data || []).map(t => ({
      ...t,
      name: t.name || t.teacher_name || 'بدون اسم',
      gender: t.gender || 'ذكر',
      stage_section: t.stage_section || 'غير محدد'
    }));

    allSubjects = sbRes.data || [];
    renderAllViews();
  } catch (e) {
    showStatusBanner('⚠️ حدث خطأ أثناء جلب البيانات: ' + e.message, true);
  }
}

function renderAllViews() {
  populateDropdowns();
  renderStudentsTable();
  renderTeachersList();
  renderSubjectsSummary();
  renderTeacherField();
  if (currentActiveTab === 'sections-tab') {
    if (selectedAuditStage && selectedAuditSection) {
      openSectionStudents(selectedAuditStage, selectedAuditSection);
    } else if (selectedAuditStage) {
      openStageSections(selectedAuditStage);
    } else {
      showStagesOverview();
    }
  }
}

// ========================================================
// 4. إدارة التلاميذ + التولد والعمر التلقائي + الحالة والسلوك
// ========================================================
async function saveStudent() {
  const id = document.getElementById('student-id').value;
  const preview = document.getElementById('student-photo-preview');
  const payload = {
    full_name: document.getElementById('student-name').value.trim(),
    gender: document.getElementById('student-gender').value,
    birth_year: document.getElementById('student-birth-year').value.trim(),
    stage: document.getElementById('student-stage').value,
    section: document.getElementById('student-section').value,
    status: document.getElementById('student-status').value,
    behavior: document.getElementById('student-behavior').value,
    phone_address: document.getElementById('student-phone').value.trim(),
    notes: document.getElementById('student-notes').value.trim(),
    photo_url: preview.src
  };

  if (!payload.full_name) return alert('يرجى إدخال اسم التلميذ');

  if (supabaseClient) {
    if (id) {
      const { error } = await supabaseClient.from(STUDENTS_TABLE).update(payload).eq('id', id);
      if (error) return alert('خطأ في التعديل: ' + error.message);
    } else {
      const { error } = await supabaseClient.from(STUDENTS_TABLE).insert([payload]);
      if (error) return alert('خطأ في الحفظ: ' + error.message);
    }
    await refreshAllData();
  } else {
    if (id) {
      const idx = allStudents.findIndex(s => s.id == id);
      if (idx !== -1) allStudents[idx] = { ...allStudents[idx], ...payload };
    } else {
      allStudents.unshift({ id: Date.now(), ...payload, grades: {}, detailed_grades: {}, attendance_log: {} });
    }
    saveToLocalFallback();
    renderAllViews();
  }

  resetStudentForm();
}

function editStudentById(id) {
  const st = allStudents.find(s => s.id == id);
  if (!st) return;

  switchTab('students-tab', document.querySelectorAll('.nav-btn')[0]);

  document.getElementById('student-id').value = st.id;
  document.getElementById('student-name').value = st.full_name;
  document.getElementById('student-gender').value = st.gender || 'ذكر';
  document.getElementById('student-birth-year').value = st.birth_year || '';
  calculateAgeFromBirthYear();
  document.getElementById('student-stage').value = st.stage;
  document.getElementById('student-section').value = st.section;
  document.getElementById('student-status').value = st.status || 'مستمر بالدراسة';
  document.getElementById('student-behavior').value = st.behavior || 'لم يُقيّم بعد';
  document.getElementById('student-phone').value = st.phone_address || '';
  document.getElementById('student-notes').value = st.notes || '';

  const preview = document.getElementById('student-photo-preview');
  const hasCustom = st.photo_url && !st.photo_url.startsWith('data:image/svg+xml');
  preview.src = hasCustom ? st.photo_url : (st.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
  preview.dataset.customImage = hasCustom ? "true" : "";
}

function resetStudentForm() {
  document.getElementById('student-id').value = '';
  document.getElementById('student-name').value = '';
  document.getElementById('student-birth-year').value = '';
  document.getElementById('student-age').value = '';
  document.getElementById('student-status').value = 'مستمر بالدراسة';
  document.getElementById('student-behavior').value = 'لم يُقيّم بعد';
  document.getElementById('student-phone').value = '';
  document.getElementById('student-notes').value = '';
  document.getElementById('student-photo-file').value = '';
  const preview = document.getElementById('student-photo-preview');
  delete preview.dataset.customImage;
  updateDefaultAvatar('student');
  document.getElementById('student-name').focus();
}

async function deleteStudent(id) {
  const st = allStudents.find(s => s.id == id);
  if (!st) return;
  if (!confirm(`⚠️ تحذير هام: هل أنت متأكد من حذف قيد التلميذ (${st.full_name}) نهائياً؟`)) return;

  if (supabaseClient) {
    await supabaseClient.from(STUDENTS_TABLE).delete().eq('id', id);
    await refreshAllData();
  } else {
    allStudents = allStudents.filter(s => s.id != id);
    saveToLocalFallback();
    renderAllViews();
  }
}

function renderStudentsTable() {
  const q = document.getElementById('search-student-input').value.trim();
  const tbody = document.getElementById('students-tbody');
  tbody.innerHTML = '';

  const currentYear = new Date().getFullYear();
  const filtered = allStudents.filter(s => s.full_name.includes(q));
  filtered.forEach(st => {
    const hasCustom = st.photo_url && !st.photo_url.startsWith('data:image/svg+xml');
    const avatar = hasCustom ? st.photo_url : (st.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
    const gradesSummary = st.grades && Object.keys(st.grades).length > 0
      ? Object.entries(st.grades).map(([k, v]) => `${k}: ${v}`).join(' | ')
      : 'لا توجد درجات';
    const statusBadge = (st.status === 'منقطع' || st.status === 'مفصول')
      ? `<span style="color:#dc2626; font-weight:bold;">${st.status}</span>`
      : `<span style="color:#16a34a; font-weight:bold;">${st.status || 'مستمر بالدراسة'}</span>`;

    const birthAgeText = st.birth_year
      ? `${st.birth_year} (${currentYear - parseInt(st.birth_year)} سنة)`
      : '-';

    tbody.innerHTML += `
      <tr>
        <td><img src="${avatar}" style="width:40px; height:40px; border-radius:50%; object-fit:cover;"></td>
        <td><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
        <td>${birthAgeText}</td>
        <td>${st.stage} (${st.section})</td>
        <td>${statusBadge}</td>
        <td><strong>${st.behavior || 'لم يُقيّم بعد'}</strong></td>
        <td class="grade-col">${gradesSummary}</td>
        <td>${st.notes || '-'}</td>
        <td class="no-print">
          <button type="button" class="btn btn-blue" onclick="editStudentById(${st.id})">تعديل</button>
          <button type="button" class="btn btn-danger" onclick="deleteStudent(${st.id})">حذف</button>
        </td>
      </tr>
    `;
  });
}

function filterStudentsTable() { renderStudentsTable(); }

// ========================================================
// 5. إدارة الشعب والمراحل (المربعات التفاعلية الثلاثية + نقل التلاميذ)
// ========================================================
function showStagesOverview() {
  selectedAuditStage = null;
  selectedAuditSection = null;

  const stagesGrid = document.getElementById('stages-cards-grid');
  const sectionsGrid = document.getElementById('stage-sections-grid');
  const studentsView = document.getElementById('section-students-view');
  const breadcrumb = document.getElementById('sections-breadcrumb');

  stagesGrid.style.display = 'grid';
  sectionsGrid.style.display = 'none';
  studentsView.style.display = 'none';

  breadcrumb.innerHTML = `<span class="stat-badge" style="background:#1e293b;">إجمالي تلاميذ المدرسة: ${allStudents.length} تلميذ — اختر المرحلة لعرض تفاصيل شعبها</span>`;

  const stages = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس'];
  const allPossibleSections = ['أ', 'ب', 'ج', 'د'];
  stagesGrid.innerHTML = '';

  stages.forEach(stg => {
    const stageStudents = allStudents.filter(s => s.stage === stg);
    const activeSecs = Array.from(new Set(stageStudents.map(s => s.section)));
    const secCountDisplay = activeSecs.length > 0 ? activeSecs.length : 4;

    let secLines = '';
    allPossibleSections.forEach(sec => {
      const count = stageStudents.filter(s => s.section === sec).length;
      secLines += `<div style="display:flex; justify-content:space-between; padding:3px 0; border-bottom:1px dashed #e2e8f0; font-size:13px;">
        <span>شعبة (${sec}):</span>
        <strong style="color:${count > 0 ? '#1d4ed8' : '#94a3b8'};">${count} تلميذ</strong>
      </div>`;
    });

    stagesGrid.innerHTML += `
      <div class="card-box" onclick="openStageSections('${stg}')" style="cursor:pointer; border:2px solid #cbd5e1; transition:0.2s; margin-bottom:0;" onmouseover="this.style.borderColor='#2563eb'" onmouseout="this.style.borderColor='#cbd5e1'">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <h3 style="color:#1e3a8a;">🏫 الصف ${stg} الابتدائي</h3>
          <span class="stat-badge" style="font-size:11px;">${stageStudents.length} تلميذ</span>
        </div>
        <div style="background:#eff6ff; color:#1d4ed8; padding:4px 8px; border-radius:6px; font-size:12px; font-weight:bold; margin-bottom:8px; text-align:center;">
          عدد الشعب المتاحة: ${secCountDisplay} شعب
        </div>
        ${secLines}
        <div style="text-align:center; margin-top:10px; font-size:12px; color:#2563eb; font-weight:bold;">اضغط لفتح شعب المرحلة ⬅️</div>
      </div>
    `;
  });
}

function openStageSections(stageName) {
  selectedAuditStage = stageName;
  selectedAuditSection = null;

  const stagesGrid = document.getElementById('stages-cards-grid');
  const sectionsGrid = document.getElementById('stage-sections-grid');
  const studentsView = document.getElementById('section-students-view');
  const breadcrumb = document.getElementById('sections-breadcrumb');

  stagesGrid.style.display = 'none';
  sectionsGrid.style.display = 'grid';
  studentsView.style.display = 'none';

  const stageStudents = allStudents.filter(s => s.stage === stageName);
  breadcrumb.innerHTML = `
    <span class="stat-badge" style="background:#1e293b;">الصف ${stageName} الابتدائي (الإجمالي: ${stageStudents.length} تلميذ)</span>
    <button type="button" class="btn btn-dark" onclick="showStagesOverview()">🔙 العودة لكل المراحل</button>
  `;

  const sections = ['أ', 'ب', 'ج', 'د'];
  sectionsGrid.innerHTML = '';

  sections.forEach(sec => {
    const count = stageStudents.filter(s => s.section === sec).length;
    sectionsGrid.innerHTML += `
      <div class="card-box" onclick="openSectionStudents('${stageName}', '${sec}')" style="cursor:pointer; text-align:center; border:2px solid #93c5fd; margin-bottom:0;" onmouseover="this.style.background='#eff6ff'" onmouseout="this.style.background='#ffffff'">
        <h2 style="color:#1d4ed8; margin-bottom:8px;">شعبة (${sec})</h2>
        <div style="font-size:22px; font-weight:bold; color:#0f172a; margin-bottom:6px;">${count} تلميذ</div>
        <small style="color:#2563eb; font-weight:bold;">اضغط لعرض التلاميذ ونقلهم ⬅️</small>
      </div>
    `;
  });
}

function openSectionStudents(stageName, sectionName) {
  selectedAuditStage = stageName;
  selectedAuditSection = sectionName;

  const stagesGrid = document.getElementById('stages-cards-grid');
  const sectionsGrid = document.getElementById('stage-sections-grid');
  const studentsView = document.getElementById('section-students-view');
  const breadcrumb = document.getElementById('sections-breadcrumb');

  stagesGrid.style.display = 'none';
  sectionsGrid.style.display = 'none';
  studentsView.style.display = 'block';

  const list = allStudents.filter(s => s.stage === stageName && s.section === sectionName);
  breadcrumb.innerHTML = `
    <span class="stat-badge" style="background:#1e293b;">الصف ${stageName} الابتدائي — شعبة (${sectionName}) | العدد: ${list.length} تلميذ</span>
    <div style="display:flex; gap:6px;">
      <button type="button" class="btn btn-blue" onclick="openStageSections('${stageName}')">🔙 شعب الصف ${stageName}</button>
      <button type="button" class="btn btn-dark" onclick="showStagesOverview()">🏠 كل المراحل</button>
    </div>
  `;

  renderAuditRows(list);
}

function searchInAuditView() {
  const q = document.getElementById('audit-student-name').value.trim();
  if (!q) return showStagesOverview();

  document.getElementById('stages-cards-grid').style.display = 'none';
  document.getElementById('stage-sections-grid').style.display = 'none';
  document.getElementById('section-students-view').style.display = 'block';

  const matches = allStudents.filter(s => s.full_name.includes(q));
  document.getElementById('sections-breadcrumb').innerHTML = `
    <span class="stat-badge" style="background:#1e293b;">نتائج البحث بالاسم: (${matches.length}) تلميذ</span>
    <button type="button" class="btn btn-dark" onclick="document.getElementById('audit-student-name').value=''; showStagesOverview()">🔙 إلغاء البحث</button>
  `;
  renderAuditRows(matches);
}

function renderAuditRows(studentsList) {
  const tbody = document.getElementById('audit-tbody');
  tbody.innerHTML = '';

  if (studentsList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#64748b;">لا يوجد تلاميذ مسجلون في هذه الشعبة حالياً.</td></tr>`;
    return;
  }

  studentsList.forEach(st => {
    const gradesText = st.grades && Object.keys(st.grades).length > 0
      ? Object.entries(st.grades).map(([k, v]) => `<strong>${k}:</strong> ${v}`).join(' | ')
      : 'لا توجد درجات';
    const evaluationHtml = calculateStudentGradeEvaluation(st.grades);

    tbody.innerHTML += `
      <tr>
        <td><span class="clickable-name" onclick="editStudentById(${st.id})" title="اضغط لعرض التفاصيل الكاملة أو التعديل">${st.full_name}</span></td>
        <td>${st.stage} - شعبة ${st.section}</td>
        <td class="grade-col">${gradesText}</td>
        <td class="grade-col">${evaluationHtml}</td>
        <td>${st.status || 'مستمر بالدراسة'} <br><small style="color:#475569;">السلوك: ${st.behavior || 'لم يُقيّم'}</small></td>
        <td>${st.notes || '-'}</td>
        <td class="no-print">
          <select onchange="transferStudentSection(${st.id}, this.value)" style="padding:4px 6px; font-size:12px;">
            <option value="">نقل إلى شعبة...</option>
            <option value="أ" ${st.section === 'أ' ? 'disabled' : ''}>شعبة أ</option>
            <option value="ب" ${st.section === 'ب' ? 'disabled' : ''}>شعبة ب</option>
            <option value="ج" ${st.section === 'ج' ? 'disabled' : ''}>شعبة ج</option>
            <option value="د" ${st.section === 'د' ? 'disabled' : ''}>شعبة د</option>
          </select>
        </td>
      </tr>
    `;
  });
}

async function transferStudentSection(studentId, newSection) {
  if (!newSection) return;
  const st = allStudents.find(s => s.id == studentId);
  if (!st) return;

  if (!confirm(`هل تريد نقل التلميذ (${st.full_name}) من شعبة (${st.section}) إلى شعبة (${newSection})؟`)) {
    renderAllViews();
    return;
  }

  st.section = newSection;
  if (supabaseClient) {
    await supabaseClient.from(STUDENTS_TABLE).update({ section: newSection }).eq('id', studentId);
    await refreshAllData();
  } else {
    saveToLocalFallback();
    renderAllViews();
  }
}
// ========================================================
// 6. إدارة الملاك والمدرسين
// ========================================================
function toggleAllStages(masterCb) {
  document.querySelectorAll('.stage-cb').forEach(cb => cb.checked = masterCb.checked);
  toggleSections();
}

function toggleAllSections(masterCb) {
  document.querySelectorAll('.section-cb').forEach(cb => cb.checked = masterCb.checked);
}

function syncAllSectionsCheckbox() {
  const allSecCbs = Array.from(document.querySelectorAll('.section-cb'));
  const allSecMaster = document.getElementById('select-all-sections');
  if (allSecMaster) allSecMaster.checked = allSecCbs.length > 0 && allSecCbs.every(c => c.checked);
}

function toggleSections() {
  const allStageCbs = Array.from(document.querySelectorAll('.stage-cb'));
  const checked = allStageCbs.filter(c => c.checked);
  const allStagesMaster = document.getElementById('select-all-stages');
  if (allStagesMaster) allStagesMaster.checked = allStageCbs.length > 0 && checked.length === allStageCbs.length;

  const container = document.getElementById('sections-container');
  container.style.display = checked.length > 0 ? 'block' : 'none';
  if (checked.length === 0) {
    document.querySelectorAll('.section-cb').forEach(c => c.checked = false);
    const allSecMaster = document.getElementById('select-all-sections');
    if (allSecMaster) allSecMaster.checked = false;
  }
}

function getSelectedStagesAndSections() {
  const allStageCbs = Array.from(document.querySelectorAll('.stage-cb'));
  const allSecCbs = Array.from(document.querySelectorAll('.section-cb'));
  const stages = allStageCbs.filter(c => c.checked).map(c => c.value);
  const sections = allSecCbs.filter(c => c.checked).map(c => c.value);

  if (stages.length === 0) return 'غير محدد';
  const stageText = (stages.length === allStageCbs.length) ? 'جميع المراحل' : stages.join('، ');
  let secText = '';
  if (sections.length > 0) {
    secText = (sections.length === allSecCbs.length) ? ' / شعبة (جميع الشعب)' : ` / شعبة (${sections.join('، ')})`;
  }
  return `${stageText}${secText}`;
}

function setCheckboxesFromSavedText(text) {
  document.querySelectorAll('.stage-cb, .section-cb').forEach(c => c.checked = false);
  const allStagesMaster = document.getElementById('select-all-stages');
  const allSecMaster = document.getElementById('select-all-sections');
  if (allStagesMaster) allStagesMaster.checked = false;
  if (allSecMaster) allSecMaster.checked = false;

  if (!text || text === 'غير محدد') return toggleSections();

  const [stagesPart, secPart] = text.split(' / شعبة ');
  if (stagesPart && stagesPart.includes('جميع المراحل')) {
    document.querySelectorAll('.stage-cb').forEach(c => c.checked = true);
  } else {
    const savedStages = (stagesPart || '').split('، ').map(s => s.trim());
    document.querySelectorAll('.stage-cb').forEach(c => { if (savedStages.includes(c.value)) c.checked = true; });
  }

  toggleSections();

  if (secPart && secPart.includes('جميع الشعب')) {
    document.querySelectorAll('.section-cb').forEach(c => c.checked = true);
  } else {
    const savedSecs = (secPart || '').replace(/[()]/g, '').split('، ').map(s => s.trim());
    document.querySelectorAll('.section-cb').forEach(c => { if (savedSecs.includes(c.value)) c.checked = true; });
  }
  syncAllSectionsCheckbox();
}

async function saveTeacher() {
  const id = document.getElementById('teacher-id').value;
  const preview = document.getElementById('teacher-photo-preview');
  const payload = {
    name: document.getElementById('teacher-name').value.trim(),
    gender: document.getElementById('teacher-gender').value,
    specialty: document.getElementById('teacher-specialty').value.trim(),
    subject: document.getElementById('teacher-subject').value.trim(),
    lessons_count: parseInt(document.getElementById('teacher-lessons').value) || 0,
    degree: document.getElementById('teacher-degree').value.trim(),
    username: document.getElementById('teacher-user').value.trim() || `user_${Date.now()}`,
    stage_section: getSelectedStagesAndSections(),
    photo_url: preview.src
  };

  if (!payload.name) return alert('يرجى إدخال اسم المعلم');

  if (supabaseClient) {
    if (id) {
      const { error } = await supabaseClient.from(TEACHERS_TABLE).update(payload).eq('id', id);
      if (error) return alert('خطأ في التعديل: ' + error.message);
    } else {
      const { error } = await supabaseClient.from(TEACHERS_TABLE).insert([payload]);
      if (error) return alert('خطأ في الحفظ: ' + error.message);
    }
    await refreshAllData();
  } else {
    if (id) {
      const idx = allTeachers.findIndex(t => t.id == id);
      if (idx !== -1) allTeachers[idx] = { ...allTeachers[idx], ...payload };
    } else {
      allTeachers.unshift({ id: Date.now(), ...payload });
    }
    saveToLocalFallback();
    renderAllViews();
  }

  resetTeacherForm();
}

function editTeacher(id) {
  const t = allTeachers.find(x => x.id == id);
  if (!t) return;
  document.getElementById('teacher-id').value = t.id;
  document.getElementById('teacher-name').value = t.name;
  document.getElementById('teacher-gender').value = t.gender || 'ذكر';
  document.getElementById('teacher-specialty').value = t.specialty || '';
  document.getElementById('teacher-subject').value = t.subject || '';
  document.getElementById('teacher-lessons').value = t.lessons_count || 0;
  document.getElementById('teacher-degree').value = t.degree || '';
  document.getElementById('teacher-user').value = t.username || '';
  setCheckboxesFromSavedText(t.stage_section);

  const preview = document.getElementById('teacher-photo-preview');
  const hasCustom = t.photo_url && !t.photo_url.startsWith('data:image/svg+xml');
  preview.src = hasCustom ? t.photo_url : (t.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
  preview.dataset.customImage = hasCustom ? "true" : "";
}

function resetTeacherForm() {
  document.getElementById('teacher-id').value = '';
  document.getElementById('teacher-name').value = '';
  document.getElementById('teacher-specialty').value = '';
  document.getElementById('teacher-subject').value = '';
  document.getElementById('teacher-lessons').value = '0';
  document.getElementById('teacher-user').value = '';
  document.getElementById('teacher-photo-file').value = '';
  setCheckboxesFromSavedText('');
  const preview = document.getElementById('teacher-photo-preview');
  delete preview.dataset.customImage;
  updateDefaultAvatar('teacher');
  document.getElementById('teacher-name').focus();
}

async function deleteTeacher(id) {
  const t = allTeachers.find(x => x.id == id);
  if (!t) return;
  if (!confirm(`⚠️ تحذير هام: هل أنت متأكد من حذف قيد المعلم (${t.name})؟`)) return;

  if (supabaseClient) {
    await supabaseClient.from(TEACHERS_TABLE).delete().eq('id', id);
    await refreshAllData();
  } else {
    allTeachers = allTeachers.filter(x => x.id != id);
    saveToLocalFallback();
    renderAllViews();
  }
}

function deleteSelectedTeacherBySearch() {
  const q = document.getElementById('search-teacher-input').value.trim();
  if (!q) return alert('اكتب اسم المعلم في مربع البحث أولاً');
  const match = allTeachers.find(t => t.name.includes(q));
  if (!match) return alert('لم يتم العثور على معلم بهذا الاسم');
  deleteTeacher(match.id);
}

function renderTeachersList() {
  const q = document.getElementById('search-teacher-input').value.trim();
  const container = document.getElementById('teachers-cards-container');
  container.innerHTML = '';

  allTeachers.filter(t => t.name.includes(q) || (t.subject || '').includes(q)).forEach(t => {
    const hasCustom = t.photo_url && !t.photo_url.startsWith('data:image/svg+xml');
    const avatar = hasCustom ? t.photo_url : (t.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
    container.innerHTML += `
      <div class="teacher-card">
        <div style="display:flex; align-items:center; gap:10px;">
          <img src="${avatar}" style="width:55px; height:55px; border-radius:8px; object-fit:cover;">
          <div>
            <h4>${t.name}</h4>
            <small style="color:#64748b;">${t.degree || ''}</small>
          </div>
        </div>
        <p style="font-size:13px;"><strong>الاختصاص:</strong> ${t.specialty || '-'}</p>
        <p style="font-size:13px;"><strong>المادة:</strong> ${t.subject || '-'}</p>
        <p style="font-size:13px;"><strong>الحصص:</strong> ${t.lessons_count} حصة</p>
        <p style="font-size:13px; color:#1d4ed8;"><strong>المراحل والشعب:</strong> ${t.stage_section}</p>
        <div style="display:flex; gap:6px; margin-top:auto;">
          <button type="button" class="btn btn-blue" style="flex:1; justify-content:center;" onclick="editTeacher(${t.id})">تعديل</button>
          <button type="button" class="btn btn-danger" style="flex:1; justify-content:center;" onclick="deleteTeacher(${t.id})">حذف</button>
        </div>
      </div>
    `;
  });
}

function filterTeachersList() { renderTeachersList(); }

// ========================================================
// 7. المواد الدراسية والجدول الأسبوعي والامتحانات (البروتوكول العراقي)
// ========================================================
function populateDropdowns() {
  const teacherSelect = document.getElementById('new-subject-teacher');
  if (teacherSelect) {
    teacherSelect.innerHTML = '';
    allTeachers.forEach(t => {
      teacherSelect.innerHTML += `<option value="${t.username}">${t.name} (${t.subject || ''})</option>`;
    });
  }

  const tfRoleSelect = document.getElementById('tf-viewer-role');
  const currentTfRole = tfRoleSelect ? tfRoleSelect.value : 'admin';
  if (tfRoleSelect) {
    tfRoleSelect.innerHTML = `<option value="admin">مدير المدرسة (صلاحية كاملة لجميع المواد)</option>`;
    allTeachers.forEach(t => {
      tfRoleSelect.innerHTML += `<option value="${t.username}">المعلم: ${t.name} (مادة: ${t.subject || 'غير محددة'})</option>`;
    });
    tfRoleSelect.value = currentTfRole;
  }

  const tfSubSelect = document.getElementById('tf-selected-subject');
  if (tfSubSelect) {
    const prevSub = tfSubSelect.value;
    tfSubSelect.innerHTML = '';
    const uniqueSubNames = Array.from(new Set(allSubjects.map(s => s.subject_name)));
    if (uniqueSubNames.length === 0) {
      tfSubSelect.innerHTML = `<option value="المادة العامة">المادة العامة (أضف مواد من تبويب 4)</option>`;
    } else {
      uniqueSubNames.forEach(name => {
        tfSubSelect.innerHTML += `<option value="${name}">${name}</option>`;
      });
      if (prevSub && uniqueSubNames.includes(prevSub)) tfSubSelect.value = prevSub;
    }
  }
}

async function addSubject() {
  const name = document.getElementById('new-subject-name').value.trim();
  const stage = document.getElementById('new-subject-stage').value;
  const weeklyLessons = parseInt(document.getElementById('new-subject-weekly-lessons').value) || 3;
  const teacherUser = document.getElementById('new-subject-teacher').value;

  if (!name) return alert('أدخل اسم المادة الدراسية');
  const newSub = {
    subject_name: name,
    stage_name: stage,
    weekly_lessons: weeklyLessons,
    teacher_username: teacherUser
  };

  if (supabaseClient) {
    await supabaseClient.from(SUBJECTS_TABLE).insert([newSub]);
    await refreshAllData();
  } else {
    allSubjects.push({ id: Date.now(), ...newSub });
    saveToLocalFallback();
    renderAllViews();
  }
  document.getElementById('new-subject-name').value = '';
  switchSubjectSubView('subjects-list');
}

async function deleteSubject(id) {
  if (!confirm('هل تريد حذف هذه المادة الدراسية؟')) return;
  if (supabaseClient) {
    await supabaseClient.from(SUBJECTS_TABLE).delete().eq('id', id);
    await refreshAllData();
  } else {
    allSubjects = allSubjects.filter(s => s.id != id);
    saveToLocalFallback();
    renderAllViews();
  }
}

function renderSubjectsSummary() {
  const tbody = document.getElementById('subjects-summary-tbody');
  const statsBar = document.getElementById('subjects-stats-bar');
  if (!tbody || !statsBar) return;

  const activeSectionsSet = new Set(allStudents.map(s => `${s.stage}-${s.section}`));
  statsBar.innerHTML = `
    <span class="stat-badge" style="background:#1e293b;">إجمالي المواد المدخلة: ${allSubjects.length} مادة</span>
    <span class="stat-badge">عدد الشعب الفعالة بالمدرسة: ${activeSectionsSet.size} شعبة</span>
  `;

  tbody.innerHTML = '';
  allSubjects.forEach(sub => {
    const teacher = allTeachers.find(t => t.username === sub.teacher_username);
    const teacherName = teacher ? teacher.name : (sub.teacher_username || 'غير محدد');
    const stageSections = Array.from(new Set(allStudents.filter(s => s.stage === sub.stage_name).map(s => s.section)));
    const secText = stageSections.length > 0 ? `(${stageSections.length}) شعب: ${stageSections.join('، ')}` : '4 شعب افتراضية (أ، ب، ج، د)';

    tbody.innerHTML += `
      <tr>
        <td><strong>${sub.subject_name}</strong></td>
        <td>الصف ${sub.stage_name}</td>
        <td>${teacherName}</td>
        <td>${sub.weekly_lessons || 3} حصص</td>
        <td>${secText}</td>
        <td class="no-print">
          <button type="button" class="btn btn-danger" onclick="deleteSubject(${sub.id})">حذف</button>
        </td>
      </tr>
    `;
  });
}

function addHoliday() {
  const dateVal = document.getElementById('holiday-date').value;
  const nameVal = document.getElementById('holiday-name').value.trim();
  if (!dateVal || !nameVal) return alert('يرجى تحديد تاريخ العطلة واسم المناسبة');

  allHolidays.push({ date: dateVal, name: nameVal });
  localStorage.setItem('school_holidays', JSON.stringify(allHolidays));
  document.getElementById('holiday-date').value = '';
  document.getElementById('holiday-name').value = '';
  renderHolidays();
}

function removeHoliday(idx) {
  allHolidays.splice(idx, 1);
  localStorage.setItem('school_holidays', JSON.stringify(allHolidays));
  renderHolidays();
}

function renderHolidays() {
  const container = document.getElementById('holidays-list-tags');
  if (!container) return;
  container.innerHTML = '';
  allHolidays.forEach((h, idx) => {
    container.innerHTML += `
      <span style="background:#fef3c7; border:1px solid #f59e0b; color:#92400e; padding:3px 8px; border-radius:12px; font-size:12px; display:inline-flex; align-items:center; gap:5px;">
        <span dir="ltr">${h.date}</span> (${h.name})
        <b style="cursor:pointer; color:#dc2626;" onclick="removeHoliday(${idx})">×</b>
      </span>
    `;
  });
}

function generateWeeklySchedule() {
  const targetStage = document.getElementById('sched-stage').value;
  const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
  const periodsPerDay = 6;

  const teacherBusyMap = {};
  const stages = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس'];
  const sections = ['أ', 'ب', 'ج', 'د'];

  stages.forEach(stg => {
    const stageSubjects = allSubjects.filter(s => s.stage_name === stg);
    if (stageSubjects.length === 0) return;

    sections.forEach(sec => {
      const classKey = `${stg}-${sec}`;
      const grid = Array.from({ length: days.length }, () => Array(periodsPerDay).fill(null));

      let lessonPool = [];
      stageSubjects.forEach(sub => {
        const count = parseInt(sub.weekly_lessons) || 3;
        for (let i = 0; i < count; i++) lessonPool.push(sub);
      });

      lessonPool.forEach(sub => {
        let placed = false;
        const dayOrder = [0, 1, 2, 3, 4].sort((a, b) => {
          const countA = grid[a].filter(cell => cell && cell.subject_name === sub.subject_name).length;
          const countB = grid[b].filter(cell => cell && cell.subject_name === sub.subject_name).length;
          return countA - countB;
        });

        for (let d of dayOrder) {
          if (placed) break;
          for (let p = 0; p < periodsPerDay; p++) {
            const busyKey = `${d}-${p}-${sub.teacher_username}`;
            if (!grid[d][p] && !teacherBusyMap[busyKey]) {
              const tObj = allTeachers.find(t => t.username === sub.teacher_username);
              grid[d][p] = {
                subject_name: sub.subject_name,
                teacher_name: tObj ? tObj.name : 'معلم المادة'
              };
              teacherBusyMap[busyKey] = classKey;
              placed = true;
              break;
            }
          }
        }
      });

      masterWeeklySchedule[classKey] = grid;
    });
  });

  localStorage.setItem('school_weekly_schedule', JSON.stringify(masterWeeklySchedule));
  renderWeeklySchedulesForStage(targetStage);
  switchSubjectSubView('weekly-schedule');
}

function renderWeeklySchedulesForStage(stage) {
  const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
  const header = document.getElementById('weekly-schedule-header');
  const container = document.getElementById('weekly-schedules-multi-container');

  // تحديد الشعب الفعالة في المرحلة (أو الافتراضية أ، ب، ج، د)
  const studentSecs = Array.from(new Set(allStudents.filter(s => s.stage === stage).map(s => s.section))).sort();
  const sectionsToRender = studentSecs.length > 0 ? studentSecs : ['أ', 'ب', 'ج', 'د'];

  header.innerHTML = `<span class="stat-badge" style="background:#1e293b;">الجداول الأسبوعية المنتظمة — الصف ${stage} الابتدائي (${sectionsToRender.length} شعب) — خالية من تضارب المعلمين</span>`;
  container.innerHTML = '';

  const stageSubjects = allSubjects.filter(s => s.stage_name === stage);
  if (stageSubjects.length === 0) {
    container.innerHTML = `<div class="card-box" style="text-align:center; color:#dc2626;">يرجى إضافة المواد الدراسية للصف ${stage} أولاً لتوليد جداول الشعب.</div>`;
    return;
  }

  sectionsToRender.forEach(sec => {
    const classKey = `${stage}-${sec}`;
    const grid = masterWeeklySchedule[classKey];
    if (!grid) return;

    let rowsHtml = '';
    days.forEach((dayName, dIdx) => {
      rowsHtml += `<tr><td><strong>${dayName}</strong></td>`;
      for (let p = 0; p < 6; p++) {
        const cell = grid[dIdx][p];
        if (cell) {
          rowsHtml += `<td><strong>${cell.subject_name}</strong><br><small style="color:#2563eb;">${cell.teacher_name}</small></td>`;
        } else {
          rowsHtml += `<td style="color:#94a3b8;">فراغ / نشاط</td>`;
        }
      }
      rowsHtml += `</tr>`;
    });

    container.innerHTML += `
      <div class="card-box" style="margin-bottom: 18px; border: 2px solid #93c5fd;">
        <h3 style="color:#1e3a8a; margin-bottom:10px;">📋 جدول الصف ${stage} الابتدائي — شعبة (${sec})</h3>
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>اليوم / الدرس</th>
                <th>الدرس الأول</th>
                <th>الدرس الثاني</th>
                <th>الدرس الثالث</th>
                <th>الدرس الرابع</th>
                <th>الدرس الخامس</th>
                <th>الدرس السادس</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;
  });
}

function generateExamSchedule() {
  const examType = document.getElementById('exam-type').value;
  const stage = document.getElementById('exam-stage').value;
  const startDateStr = document.getElementById('exam-start-date').value;

  if (!startDateStr) return alert('يرجى تحديد تاريخ بدء الامتحانات');

  const stageSubjects = allSubjects.filter(s => s.stage_name === stage);
  if (stageSubjects.length === 0) return alert('لا توجد مواد مدخلة لهذه المرحلة لتكوين جدول امتحانات لها');

  const arabicDays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  let currentDate = new Date(startDateStr);

  const header = document.getElementById('exam-schedule-header');
  header.innerHTML = `<span class="stat-badge" style="background:#1e293b;">جدول ${examType} — الصف ${stage} الابتدائي (وفق تقويم وزارة التربية العراقية)</span>`;

  const tbody = document.getElementById('exam-schedule-tbody');
  tbody.innerHTML = '';

  stageSubjects.forEach((sub, idx) => {
    while (true) {
      const dayOfWeek = currentDate.getDay();
      const isoDate = currentDate.toISOString().split('T')[0];
      const isHoliday = allHolidays.some(h => h.date === isoDate);
      if (dayOfWeek !== 5 && dayOfWeek !== 6 && !isHoliday) break;
      currentDate.setDate(currentDate.getDate() + 1);
    }

    const dayName = arabicDays[currentDate.getDay()];
    const formattedDate = currentDate.toISOString().split('T')[0];

    tbody.innerHTML += `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${dayName}</strong></td>
        <td dir="ltr" style="text-align:right;">${formattedDate}</td>
        <td><strong>${sub.subject_name}</strong></td>
        <td>الصف ${stage} الابتدائي</td>
        <td>يبدأ الامتحان الساعة 8:30 صباحاً</td>
      </tr>
    `;

    currentDate.setDate(currentDate.getDate() + 1);
  });

  switchSubjectSubView('exam-schedule');
}

// ========================================================
// 8. تبويب حقل المدرس (السعي السنوي العراقي + الحضور اليومي الفعلي + السلوك)
// ========================================================
function handleTfRoleChange() {
  const role = document.getElementById('tf-viewer-role').value;
  const adminSubBox = document.getElementById('tf-admin-subject-box');
  if (adminSubBox) {
    adminSubBox.style.display = (role === 'admin') ? 'block' : 'none';
  }
  renderTeacherField();
}

function getActiveSubjectForTeacherField() {
  const role = document.getElementById('tf-viewer-role').value;
  if (role !== 'admin') {
    const t = allTeachers.find(x => x.username === role);
    return t && t.subject ? t.subject : 'المادة العامة';
  }
  const sel = document.getElementById('tf-selected-subject');
  return sel && sel.value ? sel.value : 'المادة العامة';
}

async function updateStudentBehavior(studentId, newBehavior) {
  const st = allStudents.find(s => s.id == studentId);
  if (!st) return;
  st.behavior = newBehavior;
  if (supabaseClient) {
    await supabaseClient.from(STUDENTS_TABLE).update({ behavior: newBehavior }).eq('id', studentId);
  } else {
    saveToLocalFallback();
  }
  renderStudentsTable();
}

async function updateDetailedGrade(studentId, subjectName, fieldKey, val) {
  const st = allStudents.find(s => s.id == studentId);
  if (!st) return;

  if (!st.detailed_grades) st.detailed_grades = {};
  if (!st.detailed_grades[subjectName]) {
    st.detailed_grades[subjectName] = { daily: 0, weekly: 0, monthly: 0, midyear: 0, saee: 0, final: 0 };
  }

  st.detailed_grades[subjectName][fieldKey] = Number(val) || 0;
  const d = st.detailed_grades[subjectName];

  // حساب السعي السنوي العراقي من معدل (اليومي + الأسبوعي + الشهري + نصف السنة)
  if (['daily', 'weekly', 'monthly', 'midyear'].includes(fieldKey)) {
    const preSum = (Number(d.daily) || 0) + (Number(d.weekly) || 0) + (Number(d.monthly) || 0) + (Number(d.midyear) || 0);
    d.saee = Math.round(preSum / 4);
  }

  // الدرجة النهائية = (السعي السنوي + امتحان آخر السنة) ÷ 2
  const totalScore = (Number(d.saee) || 0) + (Number(d.final) || 0);
  const finalPercentage = d.final > 0 ? Math.round(totalScore / 2) : (Number(d.saee) || 0);

  st.grades = { ...(st.grades || {}), [subjectName]: finalPercentage };

  if (supabaseClient) {
    await supabaseClient.from(STUDENTS_TABLE).update({
      detailed_grades: st.detailed_grades,
      grades: st.grades
    }).eq('id', studentId);
  } else {
    saveToLocalFallback();
  }

  renderTeacherField();
  renderStudentsTable();
}

async function updateDailyAttendanceRecord(studentId, dateStr, statusVal, noteVal) {
  const st = allStudents.find(s => s.id == studentId);
  if (!st) return;

  if (!st.attendance_log) st.attendance_log = {};
  const existing = st.attendance_log[dateStr] || { status: 'حاضر', note: '' };
  st.attendance_log[dateStr] = {
    status: statusVal !== null ? statusVal : existing.status,
    note: noteVal !== null ? noteVal : existing.note
  };

  if (supabaseClient) {
    await supabaseClient.from(STUDENTS_TABLE).update({
      attendance_log: st.attendance_log
    }).eq('id', studentId);
  } else {
    saveToLocalFallback();
  }
}

function renderTeacherField() {
  const viewerRoleEl = document.getElementById('tf-viewer-role');
  const stageFilterEl = document.getElementById('tf-stage-filter');
  const sectionFilterEl = document.getElementById('tf-section-filter');
  const searchInputEl = document.getElementById('tf-student-search');
  const dateInputEl = document.getElementById('tf-attendance-date');

  if (!viewerRoleEl || !stageFilterEl || !sectionFilterEl) return;

  const viewerRole = viewerRoleEl.value;
  const stageFilter = stageFilterEl.value;
  const sectionFilter = sectionFilterEl.value;
  const searchQuery = searchInputEl ? searchInputEl.value.trim() : '';
  const activeSubject = getActiveSubjectForTeacherField();
  const selectedDate = dateInputEl && dateInputEl.value ? dateInputEl.value : new Date().toISOString().split('T')[0];

  const dayNoteEl = document.getElementById('tf-day-status-note');
  if (dayNoteEl) {
    const dObj = new Date(selectedDate);
    const dayIdx = dObj.getDay();
    const holidayMatch = allHolidays.find(h => h.date === selectedDate);
    if (dayIdx === 5 || dayIdx === 6) {
      dayNoteEl.style.color = '#dc2626';
      dayNoteEl.innerText = '⚠️ تنبيه: هذا اليوم عطلة نهاية الأسبوع الرسمية (الجمعة/السبت)';
    } else if (holidayMatch) {
      dayNoteEl.style.color = '#d97706';
      dayNoteEl.innerText = `⚠️ تنبيه: هذا اليوم عطلة رسمية (${holidayMatch.name})`;
    } else {
      dayNoteEl.style.color = '#16a34a';
      dayNoteEl.innerText = '✅ يوم دوام فعلي منتظم';
    }
  }

  const scopeStudents = allStudents.filter(st => {
    const matchStage = stageFilter === 'all' || st.stage === stageFilter;
    const matchSec = sectionFilter === 'all' || st.section === sectionFilter;
    return matchStage && matchSec;
  });

  const miniTbody = document.getElementById('tf-mini-students-tbody');
  miniTbody.innerHTML = '';
  scopeStudents.forEach(st => {
    miniTbody.innerHTML += `
      <tr>
        <td style="padding: 6px 10px; font-size: 13px;"><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
        <td style="padding: 6px 10px; font-size: 12px;">${st.stage} - ${st.section}</td>
      </tr>
    `;
  });

  const resultStudents = scopeStudents.filter(st => !searchQuery || st.full_name.includes(searchQuery));

  const headerInfo = document.getElementById('tf-header-info');
  const scopeLabel = `${stageFilter === 'all' ? 'جميع المراحل' : 'الصف: ' + stageFilter} | ${sectionFilter === 'all' ? 'جميع الشعب' : 'شعبة: ' + sectionFilter}`;
  headerInfo.innerHTML = `
    <span class="stat-badge" style="background:#1e293b;">النطاق: ${scopeLabel} (${resultStudents.length} تلميذ)</span>
    <span class="stat-badge">المادة النشطة: ${activeSubject}</span>
  `;

  const colHeader = document.getElementById('tf-grades-col-header');
  if (colHeader) colHeader.innerText = viewerRole === 'admin' ? 'جميع درجات التلميذ' : `درجة مادة (${activeSubject})`;

  const resultsTbody = document.getElementById('tf-results-tbody');
  resultsTbody.innerHTML = '';
  const behaviors = ['لم يُقيّم بعد', 'ممتاز', 'جيد جداً', 'جيد', 'وسط', 'مقبول', 'سيء', 'أخرى'];

  resultStudents.forEach(st => {
    const hasCustom = st.photo_url && !st.photo_url.startsWith('data:image/svg+xml');
    const avatar = hasCustom ? st.photo_url : (st.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
    let gradesDisplay = '';

    if (viewerRole === 'admin') {
      gradesDisplay = (st.grades && Object.keys(st.grades).length > 0)
        ? Object.entries(st.grades).map(([k, v]) => `<strong>${k}:</strong> ${v}`).join(' | ')
        : 'لا توجد درجات مسجلة';
    } else {
      if (st.grades && st.grades[activeSubject] !== undefined) {
        gradesDisplay = `<strong style="color:#16a34a; font-size:15px;">${st.grades[activeSubject]}</strong>`;
      } else {
        gradesDisplay = '<span style="color:#64748b;">لا توجد درجة</span>';
      }
    }

    const currentBehavior = st.behavior || 'لم يُقيّم بعد';
    const behaviorOptions = behaviors.map(b => `<option value="${b}" ${currentBehavior === b ? 'selected' : ''}>${b}</option>`).join('');

    resultsTbody.innerHTML += `
      <tr>
        <td><img src="${avatar}" style="width:40px; height:40px; border-radius:50%; object-fit:cover;"></td>
        <td><span class="clickable-name" onclick="editStudentById(${st.id})" title="اضغط للانتقال إلى سجل التلميذ وصورته">${st.full_name}</span></td>
        <td>${st.stage}</td>
        <td>${st.section}</td>
        <td class="grade-col">${gradesDisplay}</td>
        <td>
          <select onchange="updateStudentBehavior(${st.id}, this.value)" style="padding: 4px 8px; font-weight: bold;">
            ${behaviorOptions}
          </select>
        </td>
      </tr>
    `;
  });

  const detTbody = document.getElementById('tf-detailed-grades-tbody');
  if (detTbody) {
    detTbody.innerHTML = '';
    resultStudents.forEach(st => {
      const d = (st.detailed_grades && st.detailed_grades[activeSubject])
        ? st.detailed_grades[activeSubject]
        : { daily: '', weekly: '', monthly: '', midyear: '', saee: '', final: '' };

      const saeeVal = Number(d.saee) || 0;
      const finalVal = Number(d.final) || 0;
      const totalSum = saeeVal + finalVal;
      const finalAvg = finalVal > 0 ? Math.round(totalSum / 2) : saeeVal;
      const evalBadge = (saeeVal > 0 || finalVal > 0) ? getGradeBadgeFromScore(finalAvg) : '-';

      detTbody.innerHTML += `
        <tr>
          <td><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
          <td>${st.stage} - ${st.section}</td>
          <td class="grade-col"><input type="number" min="0" max="100" value="${d.daily}" style="width:55px; text-align:center;" onchange="updateDetailedGrade(${st.id}, '${activeSubject}', 'daily', this.value)"></td>
          <td class="grade-col"><input type="number" min="0" max="100" value="${d.weekly}" style="width:55px; text-align:center;" onchange="updateDetailedGrade(${st.id}, '${activeSubject}', 'weekly', this.value)"></td>
          <td class="grade-col"><input type="number" min="0" max="100" value="${d.monthly}" style="width:55px; text-align:center;" onchange="updateDetailedGrade(${st.id}, '${activeSubject}', 'monthly', this.value)"></td>
          <td class="grade-col"><input type="number" min="0" max="100" value="${d.midyear}" style="width:55px; text-align:center;" onchange="updateDetailedGrade(${st.id}, '${activeSubject}', 'midyear', this.value)"></td>
          <td class="grade-col"><input type="number" min="0" max="100" value="${d.saee}" style="width:60px; text-align:center; background:#eff6ff; font-weight:bold;" onchange="updateDetailedGrade(${st.id}, '${activeSubject}', 'saee', this.value)"></td>
          <td class="grade-col"><input type="number" min="0" max="100" value="${d.final}" style="width:60px; text-align:center;" onchange="updateDetailedGrade(${st.id}, '${activeSubject}', 'final', this.value)"></td>
          <td class="grade-col"><strong>${totalSum}</strong> <small style="color:#64748b;">(النهائية: ${finalAvg})</small></td>
          <td class="grade-col">${evalBadge}</td>
        </tr>
      `;
    });
  }

  const attTbody = document.getElementById('tf-attendance-tbody');
  if (attTbody) {
    attTbody.innerHTML = '';
    resultStudents.forEach(st => {
      const logEntry = (st.attendance_log && st.attendance_log[selectedDate])
        ? st.attendance_log[selectedDate]
        : { status: 'حاضر', note: '' };

      attTbody.innerHTML += `
        <tr>
          <td><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
          <td>${st.stage} - ${st.section}</td>
          <td dir="ltr" style="text-align:right;"><strong>${selectedDate}</strong></td>
          <td>
            <select style="padding: 4px 8px; font-weight: bold;" onchange="updateDailyAttendanceRecord(${st.id}, '${selectedDate}', this.value, null)">
              <option value="حاضر" ${logEntry.status === 'حاضر' ? 'selected' : ''}>✅ حاضر</option>
              <option value="غائب" ${logEntry.status === 'غائب' ? 'selected' : ''}>❌ غائب</option>
              <option value="مجاز" ${logEntry.status === 'مجاز' ? 'selected' : ''}>📝 مجاز</option>
            </select>
          </td>
          <td>
            <input type="text" value="${logEntry.note || ''}" placeholder="ملاحظة للتلميذ في هذا اليوم..." style="width: 100%;" onchange="updateDailyAttendanceRecord(${st.id}, '${selectedDate}', null, this.value)">
          </td>
        </tr>
      `;
    });
  }
}

// ========================================================
// 9. التصدير (PDF / Word / Excel) والطباعة بالخصوصية
// ========================================================
function getActiveTableElement() {
  if (currentActiveTab === 'students-tab') return document.getElementById('students-table');
  if (currentActiveTab === 'sections-tab') return document.getElementById('audit-table');
  if (currentActiveTab === 'subjects-tab') {
    const visibleSub = Array.from(document.querySelectorAll('.subject-subview')).find(el => el.style.display !== 'none');
    return visibleSub ? visibleSub.querySelector('table') : document.getElementById('subjects-summary-table');
  }
  if (currentActiveTab === 'teacher-field-tab') {
    const visibleTf = Array.from(document.querySelectorAll('.tf-subview')).find(el => el.style.display !== 'none');
    return visibleTf ? visibleTf.querySelector('table') : document.getElementById('tf-results-table');
  }
  return document.getElementById('teachers-cards-container');
}

function exportCurrentTable(format) {
  const element = getActiveTableElement();
  if (!element) return;

  if (format === 'excel') {
    if (!window.XLSX) return alert('مكتبة Excel قيد التحميل، حاول بعد ثانية');
    const wb = XLSX.utils.table_to_book(element, { sheet: "القائمة" });
    XLSX.writeFile(wb, `كشف_المدرسة_${Date.now()}.xlsx`);
  } 
  else if (format === 'word') {
    const htmlContent = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' dir='rtl'><head><meta charset='utf-8'></head><body>${element.outerHTML}</body></html>`;
    const blob = new Blob(['\ufeff', htmlContent], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `كشف_المدرسة_${Date.now()}.doc`;
    link.click();
  } 
  else if (format === 'pdf') {
    if (!window.html2pdf) return alert('مكتبة PDF قيد التحميل، حاول بعد ثانية');
    const opt = {
      margin: 10,
      filename: `كشف_المدرسة_${Date.now()}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }
    };
    html2pdf().set(opt).from(element).save();
  }
}

function printTable(includeGrades) {
  if (includeGrades) {
    document.body.classList.remove('hide-grades-print');
  } else {
    document.body.classList.add('hide-grades-print');
  }
  window.print();
}
