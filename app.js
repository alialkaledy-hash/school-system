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
let subjectRubrics = JSON.parse(localStorage.getItem('subject_rubrics') || '{}');
let currentActiveTab = 'students-tab';
let selectedAuditStage = null;
let selectedAuditSection = null;

const DEFAULT_RUBRIC = [
  { key: 'c1', label: 'نشاط صفي', max: 20 },
  { key: 'c2', label: 'نشاط صفي', max: 20 },
  { key: 'c3', label: 'نشاط صفي', max: 20 },
  { key: 'ext', label: 'نشاط لاصفي', max: 20 },
  { key: 'beh', label: 'سلوك ومواظبة', max: 20 }
];

const AVATAR_BOY = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg xmlns='http://w3.org' viewBox='0 0 100 100'><rect width='100' height='100' fill='#dbeafe'/><circle cx='50' cy='38' r='18' fill='#2563eb'/><path d='M20 88 C20 65, 80 65, 80 88' fill='#2563eb'/></svg>");
const AVATAR_GIRL = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg xmlns='http://w3.org' viewBox='0 0 100 100'><rect width='100' height='100' fill='#fce7f3'/><circle cx='50' cy='38' r='18' fill='#db2777'/><path d='M20 88 C20 65, 80 65, 80 88' fill='#db2777'/></svg>");

// ========================================================
// 2. دوال الواجهة، تقسيم الشاشة المرن، وشريط التصدير الذكي
// ========================================================
function showStatusBanner(msg, isError = false) {
  const bar = document.getElementById('db-status-bar');
  if (!bar) return;
  bar.style.display = 'block';
  bar.style.background = isError ? '#fee2e2' : '#fef3c7';
  bar.style.color = isError ? '#991b1b' : '#92400e';
  bar.innerText = msg;
}

function setLayoutMode(mode) {
  const rightBox = document.getElementById('right-panel-box');
  const leftBox = document.getElementById('left-panel-box');
  const resizer = document.getElementById('panel-resizer');
  if (!rightBox || !leftBox) return;

  if (mode === 'split') {
    rightBox.style.display = 'block';
    leftBox.style.display = 'block';
    rightBox.style.width = '38%';
    rightBox.style.flex = 'none';
    leftBox.style.flex = '1';
    if (resizer) resizer.style.display = 'flex';
  } else if (mode === 'full-left') {
    rightBox.style.display = 'none';
    if (resizer) resizer.style.display = 'none';
    leftBox.style.display = 'block';
    leftBox.style.width = '100%';
    leftBox.style.flex = '1';
  } else if (mode === 'full-right') {
    leftBox.style.display = 'none';
    if (resizer) resizer.style.display = 'none';
    rightBox.style.display = 'block';
    rightBox.style.width = '100%';
    rightBox.style.flex = '1';
  }
}

function initPanelResizer() {
  const resizer = document.getElementById('panel-resizer');
  const rightBox = document.getElementById('right-panel-box');
  const workspace = document.getElementById('main-workspace');
  if (!resizer || !rightBox || !workspace) return;

  let isDragging = false;

  resizer.addEventListener('mousedown', (e) => {
    isDragging = true;
    resizer.classList.add('active');
    document.body.style.cursor = 'col-resize';
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const rect = workspace.getBoundingClientRect();
    // لأن الاتجاه RTL، اللوحة اليمنى تبدأ من rect.right
    const newRightWidth = rect.right - e.clientX;
    const minW = 240;
    const maxW = rect.width - 280;
    if (newRightWidth >= minW && newRightWidth <= maxW) {
      rightBox.style.width = newRightWidth + 'px';
      rightBox.style.flex = 'none';
    }
  });

  document.addEventListener('mouseup', () => {
    if (isDragging) {
      isDragging = false;
      resizer.classList.remove('active');
      document.body.style.cursor = '';
    }
  });
}

function updateContextualExportBar() {
  const titleEl = document.getElementById('export-context-title');
  const noGradesBtn = document.getElementById('btn-print-no-grades');
  if (!titleEl || !noGradesBtn) return;

  const tabMeta = {
    'students-tab': { title: '📄 تصدير وطباعة: سجل البطاقة المدرسية للطلاب', hasGrades: true },
    'teachers-tab': { title: '📄 تصدير وطباعة: كشف الملاك والمدرسين', hasGrades: false },
    'sections-tab': { title: '📄 تصدير وطباعة: جرد الشعب والمراحل', hasGrades: true },
    'subjects-tab': { title: '📄 تصدير وطباعة: المواد الدراسية / الجدول الأسبوعي / الامتحانات', hasGrades: false },
    'teacher-field-tab': { title: '📄 تصدير وطباعة: سجل المدرس المعروض', hasGrades: true },
    'results-tab': { title: '📄 تصدير وطباعة: النتائج النهائية / بطاقة الدرجات', hasGrades: true }
  };

  const info = tabMeta[currentActiveTab] || { title: '📄 تصدير وطباعة نتائج البحث', hasGrades: true };
  titleEl.innerText = info.title;
  noGradesBtn.style.display = info.hasGrades ? 'inline-flex' : 'none';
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

  updateContextualExportBar();

  if (tabId === 'sections-tab') showStagesOverview();
  if (tabId === 'subjects-tab') renderSubjectsSummary();
  if (tabId === 'teacher-field-tab') renderTeacherField();
  if (tabId === 'results-tab') renderResultsTab();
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

function editPrincipalName() {
  const current = localStorage.getItem('principal_name') || 'مدير المدرسة';
  const newName = prompt('أدخل اسم مدير المدرسة ليظهر في بطاقات الدرجات:', current);
  if (!newName || !newName.trim()) return;
  localStorage.setItem('principal_name', newName.trim());
  if (currentActiveTab === 'results-tab') renderResultsTab();
}

function calculateAgeFromBirthYear() {
  const birthInput = document.getElementById('student-birth-year');
  const ageInput = document.getElementById('student-age');
  if (!birthInput || !ageInput) return;

  const yearVal = parseInt(birthInput.value);
  const currentYear = new Date().getFullYear();
  if (yearVal && yearVal >= 1990 && yearVal <= currentYear) {
    ageInput.value = `${currentYear - yearVal} سنة`;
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

// الحصول على مفردات النشاط المخصصة للمادة (أو الافتراضية 20×5 = 100)
function getRubricForSubject(subjectName) {
  return subjectRubrics[subjectName] || JSON.parse(JSON.stringify(DEFAULT_RUBRIC));
}

function customizeSubjectRubric() {
  const subjectName = getActiveSubjectForTeacherField();
  const current = getRubricForSubject(subjectName);
  const updated = [];
  let sumMax = 0;

  alert(`تخصيص مفردات النشاط لمادة (${subjectName}):\nسيتم سؤالك عن اسم كل خانة ودرجتها العظمى (يفضل أن يكون مجموع الخانات الخمس = 100).`);

  for (let i = 0; i < 5; i++) {
    const newLabel = prompt(`اسم المفردة رقم (${i + 1}):`, current[i].label);
    if (newLabel === null) return;
    const newMaxStr = prompt(`الدرجة العظمى لمفردة (${newLabel || current[i].label}):`, current[i].max);
    if (newMaxStr === null) return;
    const maxVal = parseInt(newMaxStr) || 0;
    sumMax += maxVal;
    updated.push({
      key: current[i].key,
      label: newLabel.trim() || current[i].label,
      max: maxVal
    });
  }

  if (sumMax !== 100) {
    if (!confirm(`⚠️ تنبيه: مجموع الدرجات العظمى المدخلة هو (${sumMax}) وليس (100). هل تريد حفظها على أي حال؟`)) {
      return;
    }
  }

  subjectRubrics[subjectName] = updated;
  localStorage.setItem('subject_rubrics', JSON.stringify(subjectRubrics));
  renderTeacherField();
}

// حساب سجل المادة الواحد بالكامل (الفصل الأول + نصف السنة + الفصل الثاني المفصل + السعي + النهائي)
function computeIraqiSubjectRecord(rec) {
  const r = rec || {};

  // --- الفصل الأول: الشهر الأول ---
  const t1_m1_act_sum = (Number(r.m1_c1) || 0) + (Number(r.m1_c2) || 0) + (Number(r.m1_c3) || 0) + (Number(r.m1_ext) || 0) + (Number(r.m1_beh) || 0);
  const t1_m1_writ = Number(r.m1_writ) || 0;
  const t1_m1_final = (t1_m1_act_sum > 0 || t1_m1_writ > 0) ? Math.round((t1_m1_act_sum + t1_m1_writ) / 2) : 0;

  // --- الفصل الأول: الشهر الثاني ---
  const t1_m2_act_sum = (Number(r.m2_c1) || 0) + (Number(r.m2_c2) || 0) + (Number(r.m2_c3) || 0) + (Number(r.m2_ext) || 0) + (Number(r.m2_beh) || 0);
  const t1_m2_writ = Number(r.m2_writ) || 0;
  const t1_m2_final = (t1_m2_act_sum > 0 || t1_m2_writ > 0) ? Math.round((t1_m2_act_sum + t1_m2_writ) / 2) : 0;

  // معدل الفصل الأول + نصف السنة
  const term1_avg = (t1_m1_final > 0 || t1_m2_final > 0) ? Math.round((t1_m1_final + t1_m2_final) / 2) : 0;
  const midyear = Number(r.midyear) || 0;

  // --- الفصل الثاني (ما بعد نصف السنة): الشهر الأول ---
  const t2_m1_act_sum = (Number(r.t2_m1_c1) || 0) + (Number(r.t2_m1_c2) || 0) + (Number(r.t2_m1_c3) || 0) + (Number(r.t2_m1_ext) || 0) + (Number(r.t2_m1_beh) || 0);
  const t2_m1_writ = Number(r.t2_m1_writ) || 0;
  const t2_m1_final = (t2_m1_act_sum > 0 || t2_m1_writ > 0) ? Math.round((t2_m1_act_sum + t2_m1_writ) / 2) : 0;

  // --- الفصل الثاني (ما بعد نصف السنة): الشهر الثاني ---
  const t2_m2_act_sum = (Number(r.t2_m2_c1) || 0) + (Number(r.t2_m2_c2) || 0) + (Number(r.t2_m2_c3) || 0) + (Number(r.t2_m2_ext) || 0) + (Number(r.t2_m2_beh) || 0);
  const t2_m2_writ = Number(r.t2_m2_writ) || 0;
  const t2_m2_final = (t2_m2_act_sum > 0 || t2_m2_writ > 0) ? Math.round((t2_m2_act_sum + t2_m2_writ) / 2) : 0;

  // معدل الفصل الثاني
  const term2_avg = (t2_m1_final > 0 || t2_m2_final > 0) ? Math.round((t2_m1_final + t2_m2_final) / 2) : 0;

  // السعي السنوي = متوسط (معدل الفصل الأول + نصف السنة + معدل الفصل الثاني)
  const saee_parts = [term1_avg, midyear, term2_avg].filter(v => v > 0);
  const saee = saee_parts.length > 0 ? Math.round(saee_parts.reduce((a, b) => a + b, 0) / saee_parts.length) : 0;

  // الامتحان النهائي (آخر السنة) والدرجة النهائية
  const final_exam = Number(r.final_exam) || 0;
  const final_grade = final_exam > 0 ? Math.round((saee + final_exam) / 2) : saee;

  // الإكمال (الدور الثاني)
  const ikmal_exam = Number(r.ikmal_exam) || 0;
  const after_ikmal = ikmal_exam > 0 ? Math.round((saee + ikmal_exam) / 2) : 0;

  const effective_grade = after_ikmal > 0 ? after_ikmal : final_grade;

  return {
    m1_act_sum: t1_m1_act_sum, m1_final: t1_m1_final,
    m2_act_sum: t1_m2_act_sum, m2_final: t1_m2_final,
    term1_avg, midyear,
    t2_m1_act_sum, t2_m1_final,
    t2_m2_act_sum, t2_m2_final,
    term2_avg, saee,
    final_exam, final_grade,
    ikmal_exam, after_ikmal,
    effective_grade
  };
}

function getStudentOverallResult(st) {
  const gradesObj = st.grades || {};
  const entries = Object.entries(gradesObj).filter(([, v]) => v !== '' && v !== null && !isNaN(Number(v)));
  if (entries.length === 0) {
    return { total: 0, avg: 0, failedSubjects: [], statusText: 'لا توجد درجات', badgeColor: '#64748b' };
  }

  let total = 0;
  let failedSubjects = [];
  entries.forEach(([subName, val]) => {
    const num = Number(val);
    total += num;
    if (num < 50) failedSubjects.push(subName);
  });

  const avg = (total / entries.length).toFixed(1);
  if (failedSubjects.length === 0) {
    return { total, avg, failedSubjects, statusText: 'ناجح', badgeColor: '#16a34a' };
  } else if (failedSubjects.length <= 2) {
    return { total, avg, failedSubjects, statusText: `مكمل (${failedSubjects.join('، ')})`, badgeColor: '#d97706' };
  } else {
    return { total, avg, failedSubjects, statusText: `راسب (${failedSubjects.length} دروس)`, badgeColor: '#dc2626' };
  }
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

  initPanelResizer();
  updateContextualExportBar();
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
      showStatusBanner(`⚠️ خطأ في قراءة جدول الطلاب (${STUDENTS_TABLE}): ${stRes.error.message}`, true);
    }

    allStudents = (stRes.data || []).map(s => ({
      ...s,
      full_name: s.full_name || s.name || s.student_name || 'بدون اسم',
      reg_number: s.reg_number || '',
      stage: s.stage || s.grade_level || 'الأول متوسط',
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
  renderResultsTab();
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
// 4. إدارة الطلاب + رقم القيد العام + التولد والعمر التلقائي
// ========================================================
async function saveStudent() {
  const id = document.getElementById('student-id').value;
  const preview = document.getElementById('student-photo-preview');
  const payload = {
    full_name: document.getElementById('student-name').value.trim(),
    reg_number: document.getElementById('student-reg-number').value.trim(),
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

  if (!payload.full_name) return alert('يرجى إدخال اسم الطالب');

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
  document.getElementById('student-reg-number').value = st.reg_number || '';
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
  document.getElementById('student-reg-number').value = '';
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
  if (!confirm(`⚠️ تحذير هام: هل أنت متأكد من حذف قيد الطالب (${st.full_name}) نهائياً؟`)) return;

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
  const filtered = allStudents.filter(s => s.full_name.includes(q) || (s.reg_number || '').includes(q));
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
        <td><strong>${st.reg_number || '-'}</strong></td>
        <td><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
        <td>${birthAgeText}</td>
        <td>${st.stage} (${st.section})</td>
        <td>${statusBadge}</td>
        <td><strong>${st.behavior || 'لم يُقيّم بعد'}</strong></td>
        <td class="grade-col">${gradesSummary}</td>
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
// 5. إدارة الشعب والمراحل (العرض الهرمي التفاعلي + نقل الطلاب)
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

  breadcrumb.innerHTML = `<span class="stat-badge" style="background:#1e293b;">إجمالي طلاب المدرسة: ${allStudents.length} طالب — اختر المرحلة لعرض تفاصيل شعبها</span>`;

  const stages = ['الأول متوسط', 'الثاني متوسط', 'الثالث متوسط', 'الرابع', 'الخامس', 'السادس'];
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
        <strong style="color:${count > 0 ? '#1d4ed8' : '#94a3b8'};">${count} طالب</strong>
      </div>`;
    });

    stagesGrid.innerHTML += `
      <div class="card-box" onclick="openStageSections('${stg}')" style="cursor:pointer; border:2px solid #cbd5e1; transition:0.2s; margin-bottom:0;" onmouseover="this.style.borderColor='#2563eb'" onmouseout="this.style.borderColor='#cbd5e1'">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <h3 style="color:#1e3a8a;">🏫 ${stg}</h3>
          <span class="stat-badge" style="font-size:11px;">${stageStudents.length} طالب</span>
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
    <span class="stat-badge" style="background:#1e293b;">${stageName} (الإجمالي: ${stageStudents.length} طالب)</span>
    <button type="button" class="btn btn-dark" onclick="showStagesOverview()">🔙 العودة لكل المراحل</button>
  `;

  const sections = ['أ', 'ب', 'ج', 'د'];
  sectionsGrid.innerHTML = '';

  sections.forEach(sec => {
    const count = stageStudents.filter(s => s.section === sec).length;
    sectionsGrid.innerHTML += `
      <div class="card-box" onclick="openSectionStudents('${stageName}', '${sec}')" style="cursor:pointer; text-align:center; border:2px solid #93c5fd; margin-bottom:0;" onmouseover="this.style.background='#eff6ff'" onmouseout="this.style.background='#ffffff'">
        <h2 style="color:#1d4ed8; margin-bottom:8px;">شعبة (${sec})</h2>
        <div style="font-size:22px; font-weight:bold; color:#0f172a; margin-bottom:6px;">${count} طالب</div>
        <small style="color:#2563eb; font-weight:bold;">اضغط لعرض الطلاب ونقلهم ⬅️</small>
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
    <span class="stat-badge" style="background:#1e293b;">${stageName} — شعبة (${sectionName}) | العدد: ${list.length} طالب</span>
    <div style="display:flex; gap:6px;">
      <button type="button" class="btn btn-blue" onclick="openStageSections('${stageName}')">🔙 شعب ${stageName}</button>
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
    <span class="stat-badge" style="background:#1e293b;">نتائج البحث بالاسم: (${matches.length}) طالب</span>
    <button type="button" class="btn btn-dark" onclick="document.getElementById('audit-student-name').value=''; showStagesOverview()">🔙 إلغاء البحث</button>
  `;
  renderAuditRows(matches);
}

function renderAuditRows(studentsList) {
  const tbody = document.getElementById('audit-tbody');
  tbody.innerHTML = '';

  if (studentsList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#64748b;">لا يوجد طلاب مسجلون في هذه الشعبة حالياً.</td></tr>`;
    return;
  }

  studentsList.forEach(st => {
    const gradesText = st.grades && Object.keys(st.grades).length > 0
      ? Object.entries(st.grades).map(([k, v]) => `<strong>${k}:</strong> ${v}`).join(' | ')
      : 'لا توجد درجات';
    const resObj = getStudentOverallResult(st);

    tbody.innerHTML += `
      <tr>
        <td><span class="clickable-name" onclick="editStudentById(${st.id})" title="اضغط لعرض التفاصيل الكاملة">${st.full_name}</span></td>
        <td>${st.stage} - شعبة ${st.section}</td>
        <td class="grade-col">${gradesText}</td>
        <td class="grade-col"><span style="color:${resObj.badgeColor}; font-weight:bold;">${resObj.statusText} (${resObj.avg}%)</span></td>
        <td>${st.status || 'مستمر بالدراسة'} <br><small style="color:#475569;">السلوك: ${st.behavior || 'لم يُقيّم'}</small></td>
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

  if (!confirm(`هل تريد نقل الطالب (${st.full_name}) من شعبة (${st.section}) إلى شعبة (${newSection})؟`)) {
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

  if (!payload.name) return alert('يرجى إدخال اسم المدرس');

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
  if (!confirm(`⚠️ تحذير هام: هل أنت متأكد من حذف قيد المدرس (${t.name})؟`)) return;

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
  if (!q) return alert('اكتب اسم المدرس في مربع البحث أولاً');
  const match = allTeachers.find(t => t.name.includes(q));
  if (!match) return alert('لم يتم العثور على مدرس بهذا الاسم');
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
// 7. المواد الدراسية والجدول الأسبوعي والامتحانات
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
      tfRoleSelect.innerHTML += `<option value="${t.username}">المدرس: ${t.name} (مادة: ${t.subject || 'غير محددة'})</option>`;
    });
    tfRoleSelect.value = currentTfRole;
  }

  const tfSubSelect = document.getElementById('tf-selected-subject');
  if (tfSubSelect) {
    const prevSub = tfSubSelect.value;
    tfSubSelect.innerHTML = '';
    const uniqueSubNames = Array.from(new Set(allSubjects.map(s => s.subject_name)));
    if (uniqueSubNames.length === 0) {
      tfSubSelect.innerHTML = `<option value="الاجتماعيات">الاجتماعيات (أضف مواد من تبويب 4)</option>`;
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
        <td>${sub.stage_name}</td>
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
  const stages = ['الأول متوسط', 'الثاني متوسط', 'الثالث متوسط', 'الرابع', 'الخامس', 'السادس'];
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
                teacher_name: tObj ? tObj.name : 'مدرس المادة'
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

  const studentSecs = Array.from(new Set(allStudents.filter(s => s.stage === stage).map(s => s.section))).sort();
  const sectionsToRender = studentSecs.length > 0 ? studentSecs : ['أ', 'ب', 'ج', 'د'];

  header.innerHTML = `<span class="stat-badge" style="background:#1e293b;">الجداول الأسبوعية المنتظمة — ${stage} (${sectionsToRender.length} شعب) — خالية من تضارب المدرسين</span>`;
  container.innerHTML = '';

  const stageSubjects = allSubjects.filter(s => s.stage_name === stage);
  if (stageSubjects.length === 0) {
    container.innerHTML = `<div class="card-box" style="text-align:center; color:#dc2626;">يرجى إضافة المواد الدراسية لصف (${stage}) أولاً لتوليد جداول الشعب.</div>`;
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
        <h3 style="color:#1e3a8a; margin-bottom:10px;">📋 جدول ${stage} — شعبة (${sec})</h3>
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
  if (stageSubjects.length === 0) return alert('لا توجد مواد مدخلة لهذا الصف لتكوين جدول امتحانات لها');

  const arabicDays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  let currentDate = new Date(startDateStr);

  const header = document.getElementById('exam-schedule-header');
  header.innerHTML = `<span class="stat-badge" style="background:#1e293b;">جدول ${examType} — ${stage} (وفق تقويم وزارة التربية العراقية)</span>`;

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
        <td>${stage}</td>
        <td>يبدأ الامتحان الساعة 8:30 صباحاً</td>
      </tr>
    `;

    currentDate.setDate(currentDate.getDate() + 1);
  });

  switchSubjectSubView('exam-schedule');
}
// ========================================================
// 8. تبويب حقل المدرس (التنقل السريع بـ Tab/Enter + الفصل الثاني الكامل)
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
    return t && t.subject ? t.subject : 'الاجتماعيات';
  }
  const sel = document.getElementById('tf-selected-subject');
  return sel && sel.value ? sel.value : 'الاجتماعيات';
}

function handleGradeKeyNav(event, inputEl) {
  if (event.key === 'Enter') {
    event.preventDefault();
    const allInputs = Array.from(document.querySelectorAll('#tf-gradebook-container .grade-mini-input'));
    const idx = allInputs.indexOf(inputEl);
    if (idx !== -1) {
      const nextIdx = event.shiftKey ? idx - 1 : idx + 1;
      if (nextIdx >= 0 && nextIdx < allInputs.length) {
        allInputs[nextIdx].focus();
        allInputs[nextIdx].select();
      }
    }
  }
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

// تحديث فوري للخلايا المحسوبة في نفس الصف دون فقدان تركيز لوحة المفاتيح (Tab/Enter)
async function updateIraqiGradeField(studentId, subjectName, fieldKey, val, inputEl) {
  const st = allStudents.find(s => s.id == studentId);
  if (!st) return;

  if (!st.detailed_grades) st.detailed_grades = {};
  if (!st.detailed_grades[subjectName]) st.detailed_grades[subjectName] = {};

  st.detailed_grades[subjectName][fieldKey] = val === '' ? '' : Number(val);
  const calc = computeIraqiSubjectRecord(st.detailed_grades[subjectName]);

  // ترحيل الدرجة النهائية المعتمدة تلقائياً
  st.grades = { ...(st.grades || {}), [subjectName]: calc.effective_grade };

  // تحديث الخلايا المحسوبة في نفس الصف فوراً بدون إعادة بناء الجدول
  const row = inputEl ? inputEl.closest('tr') : null;
  if (row) {
    const setCell = (cls, value) => {
      const cell = row.querySelector('.' + cls);
      if (cell) cell.innerText = value;
    };
    setCell('cell-m1-act', calc.m1_act_sum);
    setCell('cell-m1-final', calc.m1_final);
    setCell('cell-m2-act', calc.m2_act_sum);
    setCell('cell-m2-final', calc.m2_final);
    setCell('cell-term1-avg', calc.term1_avg);

    setCell('cell-t2-m1-act', calc.t2_m1_act_sum);
    setCell('cell-t2-m1-final', calc.t2_m1_final);
    setCell('cell-t2-m2-act', calc.t2_m2_act_sum);
    setCell('cell-t2-m2-final', calc.t2_m2_final);
    setCell('cell-term2-avg', calc.term2_avg);

    setCell('cell-saee', calc.saee);
    setCell('cell-final-grade', calc.final_grade);
    setCell('cell-after-ikmal', calc.after_ikmal || '-');
    setCell('cell-total-sum', (calc.saee + (Number(st.detailed_grades[subjectName].final_exam) || 0)));
  }

  if (supabaseClient) {
    supabaseClient.from(STUDENTS_TABLE).update({
      detailed_grades: st.detailed_grades,
      grades: st.grades
    }).eq('id', studentId).then(() => {});
  } else {
    saveToLocalFallback();
  }

  renderStudentsTable();
  renderResultsTab();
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
  const termSelectorEl = document.getElementById('tf-term-selector');

  if (!viewerRoleEl || !stageFilterEl || !sectionFilterEl) return;

  const viewerRole = viewerRoleEl.value;
  const stageFilter = stageFilterEl.value;
  const sectionFilter = sectionFilterEl.value;
  const searchQuery = searchInputEl ? searchInputEl.value.trim() : '';
  const activeSubject = getActiveSubjectForTeacherField();
  const termMode = termSelectorEl ? termSelectorEl.value : 'term1';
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
  const scopeLabel = `${stageFilter === 'all' ? 'جميع المراحل' : stageFilter} | ${sectionFilter === 'all' ? 'جميع الشعب' : 'شعبة: ' + sectionFilter}`;
  headerInfo.innerHTML = `
    <span class="stat-badge" style="background:#1e293b;">سجل مادة (${activeSubject}) — النطاق: ${scopeLabel} (${resultStudents.length} طالب)</span>
    <span class="stat-badge">اضغط Tab أو Enter للتنقل السريع بين الخانات</span>
  `;

  // بناء سجل الدرجات الرسمي بمفرداته القابلة للتعديل
  const gbContainer = document.getElementById('tf-gradebook-container');
  const rubric = getRubricForSubject(activeSubject);
  const rubricTotalMax = rubric.reduce((sum, item) => sum + item.max, 0);
  const rubricHeadersHtml = rubric.map(item => `
    <th style="cursor:pointer;" onclick="customizeSubjectRubric()" title="اضغط لتعديل الاسم والدرجة">${item.label}<br><span style="color:#b91c1c;">${item.max}</span></th>
  `).join('');

  if (gbContainer) {
    if (termMode === 'term1') {
      let rows = '';
      resultStudents.forEach((st, idx) => {
        const rec = (st.detailed_grades && st.detailed_grades[activeSubject]) ? st.detailed_grades[activeSubject] : {};
        const calc = computeIraqiSubjectRecord(rec);
        const inp = (key, max) => `<td><input type="number" min="0" max="${max}" value="${rec[key] !== undefined ? rec[key] : ''}" class="grade-mini-input" onkeydown="handleGradeKeyNav(event, this)" oninput="updateIraqiGradeField(${st.id}, '${activeSubject}', '${key}', this.value, this)"></td>`;

        rows += `
          <tr>
            <td>${idx + 1}</td>
            <td style="text-align:right; font-weight:bold; min-width:160px;"><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
            ${inp('m1_c1', rubric[0].max)}
            ${inp('m1_c2', rubric[1].max)}
            ${inp('m1_c3', rubric[2].max)}
            ${inp('m1_ext', rubric[3].max)}
            ${inp('m1_beh', rubric[4].max)}
            <td class="calc-cell cell-m1-act">${calc.m1_act_sum}</td>
            ${inp('m1_writ', 100)}
            <td class="final-month-cell cell-m1-final">${calc.m1_final}</td>

            ${inp('m2_c1', rubric[0].max)}
            ${inp('m2_c2', rubric[1].max)}
            ${inp('m2_c3', rubric[2].max)}
            ${inp('m2_ext', rubric[3].max)}
            ${inp('m2_beh', rubric[4].max)}
            <td class="calc-cell cell-m2-act">${calc.m2_act_sum}</td>
            ${inp('m2_writ', 100)}
            <td class="final-month-cell cell-m2-final">${calc.m2_final}</td>

            <td class="calc-cell cell-term1-avg">${calc.term1_avg}</td>
            ${inp('midyear', 100)}
          </tr>
        `;
      });

      gbContainer.innerHTML = `
        <table class="iraqi-table" style="min-width: 1180px;">
          <thead>
            <tr>
              <th rowspan="2">ت</th>
              <th rowspan="2">اسم الطالب الثلاثي</th>
              <th colspan="8">درجة الشهر الأول — الفصل الأول (ما قبل نصف السنة)</th>
              <th colspan="8">درجة الشهر الثاني — الفصل الأول (ما قبل نصف السنة)</th>
              <th rowspan="2">معدل الفصل الأول<br>(100)</th>
              <th rowspan="2">درجة نصف السنة<br>(100)</th>
            </tr>
            <tr>
              ${rubricHeadersHtml}
              <th>مجموع النشاط<br>${rubricTotalMax}</th>
              <th>التحريري<br>100</th>
              <th>النهائية<br>100</th>

              ${rubricHeadersHtml}
              <th>مجموع النشاط<br>${rubricTotalMax}</th>
              <th>التحريري<br>100</th>
              <th>النهائية<br>100</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="20">لا يوجد طلاب في النطاق المحدد</td></tr>'}</tbody>
        </table>
      `;
    } else if (termMode === 'term2') {
      let rows = '';
      resultStudents.forEach((st, idx) => {
        const rec = (st.detailed_grades && st.detailed_grades[activeSubject]) ? st.detailed_grades[activeSubject] : {};
        const calc = computeIraqiSubjectRecord(rec);
        const inp = (key, max) => `<td><input type="number" min="0" max="${max}" value="${rec[key] !== undefined ? rec[key] : ''}" class="grade-mini-input" onkeydown="handleGradeKeyNav(event, this)" oninput="updateIraqiGradeField(${st.id}, '${activeSubject}', '${key}', this.value, this)"></td>`;

        rows += `
          <tr>
            <td>${idx + 1}</td>
            <td style="text-align:right; font-weight:bold; min-width:160px;"><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
            ${inp('t2_m1_c1', rubric[0].max)}
            ${inp('t2_m1_c2', rubric[1].max)}
            ${inp('t2_m1_c3', rubric[2].max)}
            ${inp('t2_m1_ext', rubric[3].max)}
            ${inp('t2_m1_beh', rubric[4].max)}
            <td class="calc-cell cell-t2-m1-act">${calc.t2_m1_act_sum}</td>
            ${inp('t2_m1_writ', 100)}
            <td class="final-month-cell cell-t2-m1-final">${calc.t2_m1_final}</td>

            ${inp('t2_m2_c1', rubric[0].max)}
            ${inp('t2_m2_c2', rubric[1].max)}
            ${inp('t2_m2_c3', rubric[2].max)}
            ${inp('t2_m2_ext', rubric[3].max)}
            ${inp('t2_m2_beh', rubric[4].max)}
            <td class="calc-cell cell-t2-m2-act">${calc.t2_m2_act_sum}</td>
            ${inp('t2_m2_writ', 100)}
            <td class="final-month-cell cell-t2-m2-final">${calc.t2_m2_final}</td>

            <td class="calc-cell cell-term2-avg">${calc.term2_avg}</td>
            <td class="final-month-cell cell-saee">${calc.saee}</td>
          </tr>
        `;
      });

      gbContainer.innerHTML = `
        <table class="iraqi-table" style="min-width: 1180px;">
          <thead>
            <tr>
              <th rowspan="2">ت</th>
              <th rowspan="2">اسم الطالب الثلاثي</th>
              <th colspan="8">درجة الشهر الأول — الفصل الثاني (ما بعد نصف السنة)</th>
              <th colspan="8">درجة الشهر الثاني — الفصل الثاني (ما بعد نصف السنة)</th>
              <th rowspan="2">معدل الفصل الثاني<br>(100)</th>
              <th rowspan="2">السعي السنوي<br>(100)</th>
            </tr>
            <tr>
              ${rubricHeadersHtml}
              <th>مجموع النشاط<br>${rubricTotalMax}</th>
              <th>التحريري<br>100</th>
              <th>النهائية<br>100</th>

              ${rubricHeadersHtml}
              <th>مجموع النشاط<br>${rubricTotalMax}</th>
              <th>التحريري<br>100</th>
              <th>النهائية<br>100</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="20">لا يوجد طلاب في النطاق المحدد</td></tr>'}</tbody>
        </table>
      `;
    } else {
      let rows = '';
      resultStudents.forEach((st, idx) => {
        const rec = (st.detailed_grades && st.detailed_grades[activeSubject]) ? st.detailed_grades[activeSubject] : {};
        const calc = computeIraqiSubjectRecord(rec);
        const inp = (key, max) => `<td><input type="number" min="0" max="${max}" value="${rec[key] !== undefined ? rec[key] : ''}" class="grade-mini-input" style="width:58px !important;" onkeydown="handleGradeKeyNav(event, this)" oninput="updateIraqiGradeField(${st.id}, '${activeSubject}', '${key}', this.value, this)"></td>`;
        const totalSum = calc.saee + (Number(rec.final_exam) || 0);

        rows += `
          <tr>
            <td>${idx + 1}</td>
            <td style="text-align:right; font-weight:bold;"><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
            <td class="calc-cell cell-term1-avg">${calc.term1_avg}</td>
            <td class="calc-cell">${calc.midyear}</td>
            <td class="calc-cell cell-term2-avg">${calc.term2_avg}</td>
            <td class="final-month-cell cell-saee">${calc.saee}</td>
            ${inp('final_exam', 100)}
            <td class="calc-cell cell-total-sum">${totalSum}</td>
            <td class="calc-cell cell-final-grade" style="font-size:14px;">${calc.final_grade}</td>
            ${inp('ikmal_exam', 100)}
            <td class="final-month-cell cell-after-ikmal" style="font-size:14px;">${calc.after_ikmal || '-'}</td>
          </tr>
        `;
      });

      gbContainer.innerHTML = `
        <table class="iraqi-table" style="min-width: 980px;">
          <thead>
            <tr>
              <th>ت</th>
              <th>اسم الطالب الثلاثي</th>
              <th>معدل الفصل الأول</th>
              <th>درجة نصف السنة</th>
              <th>معدل الفصل الثاني</th>
              <th>السعي السنوي (100)</th>
              <th>امتحان آخر السنة (د1)</th>
              <th>المجموع (السعي+النهائي)</th>
              <th>الدرجة النهائية (100)</th>
              <th>درجة الإكمال (د2)</th>
              <th>الدرجة بعد الإكمال</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="11">لا يوجد طلاب في النطاق المحدد</td></tr>'}</tbody>
        </table>
      `;
    }
  }

  // 2. جدول النظرة العامة والسلوك
  const colHeader = document.getElementById('tf-grades-col-header');
  if (colHeader) colHeader.innerText = viewerRole === 'admin' ? 'جميع درجات الطالب' : `درجة مادة (${activeSubject})`;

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
        <td><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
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

  // 3. سجل الحضور اليومي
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
            <input type="text" value="${logEntry.note || ''}" placeholder="ملاحظة للطالب في هذا اليوم..." style="width: 100%;" onchange="updateDailyAttendanceRecord(${st.id}, '${selectedDate}', null, this.value)">
          </td>
        </tr>
      `;
    });
  }
}

// ========================================================
// 9. تبويب النتائج + بطاقة الدرجات النهائية الرسمية للطباعة
// ========================================================
function renderResultsTab() {
  const nameFilter = document.getElementById('res-search-name') ? document.getElementById('res-search-name').value.trim() : '';
  const stageFilter = document.getElementById('res-stage-filter') ? document.getElementById('res-stage-filter').value : 'all';
  const sectionFilter = document.getElementById('res-section-filter') ? document.getElementById('res-section-filter').value : 'all';
  const statusFilter = document.getElementById('res-status-filter') ? document.getElementById('res-status-filter').value : 'all';

  const tbody = document.getElementById('final-results-tbody');
  const summaryBox = document.getElementById('results-summary-content');
  if (!tbody || !summaryBox) return;

  let passedCount = 0;
  let ikmalCount = 0;
  let failedCount = 0;

  const filtered = allStudents.filter(st => {
    const matchName = !nameFilter || st.full_name.includes(nameFilter) || (st.reg_number || '').includes(nameFilter);
    const matchStage = stageFilter === 'all' || st.stage === stageFilter;
    const matchSec = sectionFilter === 'all' || st.section === sectionFilter;
    if (!matchName || !matchStage || !matchSec) return false;

    const res = getStudentOverallResult(st);
    if (res.statusText === 'ناجح') passedCount++;
    else if (res.statusText.startsWith('مكمل')) ikmalCount++;
    else if (res.statusText.startsWith('راسب')) failedCount++;

    if (statusFilter === 'ناجح') return res.statusText === 'ناجح';
    if (statusFilter === 'مكمل') return res.statusText.startsWith('مكمل');
    if (statusFilter === 'راسب') return res.statusText.startsWith('راسب');
    return true;
  });

  const totalEvaluated = passedCount + ikmalCount + failedCount;
  const passRate = totalEvaluated > 0 ? ((passedCount / totalEvaluated) * 100).toFixed(1) : 0;

  summaryBox.innerHTML = `
    <div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px solid #cbd5e1;">
      <span>إجمالي الطلاب في النطاق:</span><strong>${filtered.length} طالب</strong>
    </div>
    <div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px solid #cbd5e1; color:#16a34a;">
      <span>✅ عدد الناجحين:</span><strong>${passedCount} طالب</strong>
    </div>
    <div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px solid #cbd5e1; color:#d97706;">
      <span>⚠️ عدد المكملين:</span><strong>${ikmalCount} طالب</strong>
    </div>
    <div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px solid #cbd5e1; color:#dc2626;">
      <span>❌ عدد الراسبين:</span><strong>${failedCount} طالب</strong>
    </div>
    <div style="display:flex; justify-content:space-between; padding:6px 0; font-size:15px; color:#1e3a8a;">
      <span>📈 نسبة النجاح العامة:</span><strong>${passRate}%</strong>
    </div>
  `;

  tbody.innerHTML = '';
  filtered.forEach(st => {
    const res = getStudentOverallResult(st);
    tbody.innerHTML += `
      <tr>
        <td><strong>${st.reg_number || '-'}</strong></td>
        <td><strong>${st.full_name}</strong></td>
        <td>${st.stage} - شعبة (${st.section})</td>
        <td class="grade-col"><strong>${res.total}</strong></td>
        <td class="grade-col"><strong>${res.avg}%</strong></td>
        <td><span style="color:${res.badgeColor}; font-weight:bold;">${res.statusText}</span></td>
        <td class="no-print">
          <button type="button" class="btn btn-primary" onclick="openOfficialReportCard(${st.id})">🪪 عرض وطباعة البطاقة الرسمية</button>
        </td>
      </tr>
    `;
  });
}

function openOfficialReportCard(studentId) {
  const st = allStudents.find(s => s.id == studentId);
  if (!st) return;

  const schoolName = (document.getElementById('school-name-display').innerText || '').replace('🏫 ', '').trim();
  const principalName = localStorage.getItem('principal_name') || 'مدير المدرسة';
  const currentYear = new Date().getFullYear();

  const stageSubjectNames = allSubjects.filter(s => s.stage_name === st.stage).map(s => s.subject_name);
  const recordedSubjectNames = Object.keys(st.detailed_grades || {});
  const gradeSubjectNames = Object.keys(st.grades || {});
  const allDisplaySubjects = Array.from(new Set([...stageSubjectNames, ...recordedSubjectNames, ...gradeSubjectNames]));

  if (allDisplaySubjects.length === 0) {
    allDisplaySubjects.push('التربية الإسلامية', 'اللغة العربية', 'اللغة الإنكليزية', 'الاجتماعيات', 'الرياضيات', 'الأحياء', 'الكيمياء', 'الفيزياء', 'الحاسوب');
  }

  let rowsHtml = '';
  let grandTotal = 0;
  let failedD1 = [];
  let failedD2 = [];

  allDisplaySubjects.forEach(subName => {
    const rec = (st.detailed_grades && st.detailed_grades[subName]) ? st.detailed_grades[subName] : {};
    const calc = computeIraqiSubjectRecord(rec);
    const fallbackGrade = (st.grades && st.grades[subName] !== undefined) ? Number(st.grades[subName]) : 0;

    const finalD1 = calc.final_grade || fallbackGrade;
    const afterIkmal = calc.after_ikmal || '';
    const effective = afterIkmal ? Number(afterIkmal) : finalD1;

    if (effective > 0) grandTotal += effective;
    if (finalD1 > 0 && finalD1 < 50) failedD1.push(subName);
    if (effective > 0 && effective < 50) failedD2.push(subName);

    rowsHtml += `
      <tr>
        <td style="font-weight:bold; background:#fef9c3;">${subName}</td>
        <td>${calc.term1_avg || '-'}</td>
        <td>${calc.midyear || '-'}</td>
        <td>${calc.term2_avg || '-'}</td>
        <td style="font-weight:bold;">${calc.saee || '-'}</td>
        <td>${calc.final_exam || '-'}</td>
        <td style="font-weight:bold; color:#1d4ed8;">${finalD1 || '-'}</td>
        <td>${calc.ikmal_exam || '-'}</td>
        <td style="font-weight:bold; color:#15803d;">${afterIkmal || '-'}</td>
      </tr>
    `;
  });

  const d1ResultText = failedD1.length === 0 ? 'ناجح' : (failedD1.length <= 2 ? `مكمل بـ (${failedD1.join('، ')})` : 'راسب');
  const d2ResultText = failedD2.length === 0 ? 'ناجح' : 'راسب';

  const container = document.getElementById('official-report-card-container');
  document.getElementById('results-list-wrapper').style.display = 'none';
  container.style.display = 'block';

  container.innerHTML = `
    <div class="no-print" style="margin-bottom: 10px; display: flex; gap: 8px;">
      <button type="button" class="btn btn-dark" onclick="closeOfficialReportCard()">🔙 العودة لقائمة النتائج</button>
      <button type="button" class="btn btn-primary" onclick="window.print()">🖨️ طباعة بطاقة الدرجات الرسمية</button>
    </div>

    <div class="iraqi-card">
      <div style="text-align:center; background:#1e3a8a; color:white; padding:8px; border-radius:6px; margin-bottom:12px;">
        <h2 style="margin:0;">بطاقة الدرجات النهائية للعام الدراسي (${currentYear - 1} - ${currentYear})</h2>
      </div>

      <div class="iraqi-card-header">
        <div>
          <p style="margin:4px 0;"><strong>اسم الطالب:</strong> ${st.full_name}</p>
          <p style="margin:4px 0;"><strong>صفه وشعبته:</strong> ${st.stage} — شعبة (${st.section})</p>
          <p style="margin:4px 0;"><strong>رقمه في سجل القيد العام:</strong> ${st.reg_number || 'غير مسجل'}</p>
        </div>
        <div style="text-align:center;">
          <div style="font-size:28px;">🇮🇶</div>
          <strong style="color:#1e3a8a;">وزارة التربية العراقية</strong>
        </div>
        <div style="text-align:left;">
          <p style="margin:4px 0;"><strong>إدارة المدرسة:</strong></p>
          <p style="margin:4px 0; color:#1e3a8a; font-weight:bold;">${schoolName}</p>
        </div>
      </div>

      <table class="iraqi-table" style="width:100%;">
        <thead>
          <tr>
            <th>الدروس</th>
            <th>معدل الفصل الأول</th>
            <th>درجة نصف السنة</th>
            <th>معدل الفصل الثاني</th>
            <th>درجة السعي السنوي</th>
            <th>درجة الامتحان النهائي</th>
            <th>الدرجة النهائية</th>
            <th>درجة الإكمال</th>
            <th>الدرجة النهائية بعد الإكمال</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr style="background:#fef08a; font-weight:bold;">
            <td>المجموع الكلي</td>
            <td colspan="8" style="font-size:16px; color:#1e3a8a;">${grandTotal}</td>
          </tr>
        </tbody>
      </table>

      <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-top:14px; border:1px solid #1e3a8a; padding:10px; border-radius:6px; background:#ffffff;">
        <div><strong>نتيجة الدور الأول:</strong> <span style="color:#1d4ed8; font-weight:bold;">${d1ResultText}</span></div>
        <div><strong>نتيجة الدور الثاني:</strong> <span style="color:#15803d; font-weight:bold;">${d2ResultText}</span></div>
      </div>

      <div style="display:flex; justify-content:space-between; margin-top:24px; padding-top:10px; font-weight:bold;">
        <span>توقيع ولي الأمر (ف1): ...................</span>
        <span>توقيع ولي الأمر (نصف السنة): ...................</span>
        <span>مدير المدرسة: ${principalName}</span>
      </div>
    </div>
  `;
}

function closeOfficialReportCard() {
  document.getElementById('official-report-card-container').style.display = 'none';
  document.getElementById('results-list-wrapper').style.display = 'block';
}

// ========================================================
// 10. التصدير الذكي والطباعة لنتائج البحث الظاهرة في التبويب الحالي
// ========================================================
function getActiveTableElement() {
  if (currentActiveTab === 'students-tab') return document.getElementById('students-table');
  if (currentActiveTab === 'sections-tab') {
    const secView = document.getElementById('section-students-view');
    if (secView && secView.style.display !== 'none') return document.getElementById('audit-table');
    return document.getElementById('left-sections-tab');
  }
  if (currentActiveTab === 'subjects-tab') {
    const visibleSub = Array.from(document.querySelectorAll('.subject-subview')).find(el => el.style.display !== 'none');
    return visibleSub ? (visibleSub.querySelector('table') || visibleSub) : document.getElementById('subjects-summary-table');
  }
  if (currentActiveTab === 'teacher-field-tab') {
    const visibleTf = Array.from(document.querySelectorAll('.tf-subview')).find(el => el.style.display !== 'none');
    return visibleTf ? (visibleTf.querySelector('table') || visibleTf) : document.getElementById('tf-gradebook-container');
  }
  if (currentActiveTab === 'results-tab') {
    const cardContainer = document.getElementById('official-report-card-container');
    if (cardContainer && cardContainer.style.display !== 'none') return cardContainer;
    return document.getElementById('final-results-table');
  }
  return document.getElementById('teachers-cards-container');
}

function exportCurrentTable(format) {
  const element = getActiveTableElement();
  if (!element) return;

  const fileNamesMap = {
    'students-tab': 'قائمة_الطلاب',
    'teachers-tab': 'كشف_الملاك_والمدرسين',
    'sections-tab': 'جرد_الشعب_والمراحل',
    'subjects-tab': 'المواد_والجداول_المدرسية',
    'teacher-field-tab': 'سجل_المدرس',
    'results-tab': 'النتائج_النهائية'
  };
  const baseName = `${fileNamesMap[currentActiveTab] || 'كشف_المدرسة'}_${new Date().toISOString().split('T')[0]}`;

  if (format === 'excel') {
    if (!window.XLSX) return alert('مكتبة Excel قيد التحميل، حاول بعد ثانية');
    const wb = XLSX.utils.table_to_book(element, { sheet: "النتائج" });
    XLSX.writeFile(wb, `${baseName}.xlsx`);
  } 
  else if (format === 'word') {
    const htmlContent = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' dir='rtl'><head><meta charset='utf-8'></head><body>${element.outerHTML}</body></html>`;
    const blob = new Blob(['\ufeff', htmlContent], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${baseName}.doc`;
    link.click();
  } 
  else if (format === 'pdf') {
    if (!window.html2pdf) return alert('مكتبة PDF قيد التحميل، حاول بعد ثانية');
    const opt = {
      margin: 8,
      filename: `${baseName}.pdf`,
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
