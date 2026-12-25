const $ = (s, r=document) => r.querySelector(s);
const app = $("#app");

const store = {
  get: (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set: (key, value) => localStorage.setItem(key, JSON.stringify(value))
};

const state = {
  user: null,
  pendingStudent: null,
  pendingPassword: "",
  registrationIdempotencyKey: store.get("sean_registration_key", ""),
  registrationEmail: store.get("sean_registration_email", ""),
  registrationSubjects: store.get("sean_registration_subjects", []),
  paymentReference: "",
  sessionChecked: false,
  tier: "Junior",
  studentData: null,
  teacherData: null,
  operationsData: null,
  attendanceClassId: "",
  attendanceSelections: {},
  mode: store.get("sean_teacher_mode", "OFFLINE"),
  online: navigator.onLine
};

let lessons = [];
let landingObserver;

function escapeHTML(value){
  return String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}

async function apiRequest(path,options={}){
  const response=await fetch(path,{credentials:"same-origin",...options,headers:{"Content-Type":"application/json",...(options.headers||{})}});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok){
    const error=new Error(payload.error||"The request could not be completed.");
    error.status=response.status;
    throw error;
  }
  return payload;
}

async function loadStudentData(){
  const data=await apiRequest("/api/student/data");
  state.studentData=data;
  lessons=data.lessons||[];
  return data;
}

async function loadTeacherData(){
  const data=await apiRequest("/api/teacher/data");
  state.teacherData=data;
  return data;
}

async function loadOperationsData(){
  const data=await apiRequest("/api/operations/data");
  state.operationsData=data;
  return data;
}

function formatNairaKobo(value){return "₦"+(Number(value||0)/100).toLocaleString("en-NG",{minimumFractionDigits:2,maximumFractionDigits:2});}

function formatDate(value,options={dateStyle:"medium",timeStyle:"short"}){
  const date=new Date(value);
  return Number.isNaN(date.getTime())?"Schedule pending":date.toLocaleString("en-NG",options);
}

function assignmentRecords(){
  const data=state.studentData||{};
  return (data.assignments||[]).map(item=>{
    const submission=(data.submissions||[]).find(row=>row.assignment_id===item.id);
    const grade=submission&&(data.grades||[]).find(row=>row.submission_id===submission.id);
    return {...item,submission,grade,status:grade?"Graded":submission?"Submitted":"Pending"};
  });
}

function toast(message) {
  const el=document.createElement("div"); el.className="toast"; el.textContent=message; document.body.appendChild(el);
  setTimeout(()=>el.remove(),3000);
}

function icon(name) {
  const paths={
    home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    book:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M4 5.5V22m4-15h8"/>',
    tasks:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="m8 12 2.5 2.5L16 9"/>',
    chart:'<path d="M4 19V5m0 14h17"/><path d="m7 15 4-4 3 2 5-6"/>',
    chat:'<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6.5A7.5 7.5 0 1 1 20 11.5Z"/><path d="M8 11h.01M12 11h.01M16 11h.01"/>',
    class:'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4m8-4v4M3 9h18m-13 4h3m-3 4h7"/>',
    content:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m10 8 6 4-6 4z"/>',
    sync:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.5-3"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.2 1-1.6 2.8-1.5-.6a8 8 0 0 1-1.7 1l-.2 1.6h-3.2l-.2-1.6a8 8 0 0 1-1.7-1l-1.5.6-1.6-2.8 1.2-1a7 7 0 0 1 0-2l-1.2-1 1.6-2.8 1.5.6a8 8 0 0 1 1.7-1l.2-1.6h3.2l.2 1.6a8 8 0 0 1 1.7 1l1.5-.6 1.6 2.8-1.2 1a7 7 0 0 1 0 2Z"/>',
    logout:'<path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5"/><path d="M14 8l4 4-4 4m4-4H8"/>'
  };
  return `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="var(--navy)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[name]||'<circle cx="12" cy="12" r="8"/>'}</svg>`;
}

function characterIllustration(kind="learner"){
  const students={
    video:{
      hair:'<path d="M20 43c-4-18 5-31 19-31 15 0 23 12 18 29l-5-5-2-8-6 7-6-7-7 8-8-2Z" fill="var(--navy)"/>',
      prop:'<path d="M18 42a19 21 0 0 1 38 0" fill="none" stroke="var(--navy)" stroke-width="4"/><rect x="17" y="39" width="7" height="14" rx="3" fill="var(--white)" stroke="var(--navy)" stroke-width="2"/><rect x="50" y="39" width="7" height="14" rx="3" fill="var(--white)" stroke="var(--navy)" stroke-width="2"/><path d="M52 72 64 58" stroke="var(--navy)" stroke-width="5" stroke-linecap="round"/><rect x="65" y="22" width="29" height="24" rx="4" fill="var(--white)" stroke="var(--navy)" stroke-width="2.5"/><path d="M76 28v12l10-6z" fill="var(--yellow)" stroke="var(--navy)" stroke-width="2"/>'
    },
    practice:{
      hair:'<path d="M21 44c-3-17 5-30 19-30 14 0 22 10 19 29l-5-5-2-8-7 7-6-7-7 8-8-2Z" fill="var(--navy)"/><circle cx="56" cy="18" r="7" fill="var(--yellow)" stroke="var(--navy)" stroke-width="2.5"/>',
      prop:'<path d="M51 71 65 54" stroke="var(--navy)" stroke-width="5" stroke-linecap="round"/><rect x="66" y="26" width="27" height="39" rx="4" fill="var(--white)" stroke="var(--navy)" stroke-width="2.5"/><path d="M72 36h14m-14 8h8m-8 8h5" stroke="var(--navy)" stroke-width="2" stroke-linecap="round"/><path d="m80 56 3 3 6-7" fill="none" stroke="var(--navy)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>'
    },
    teacher:{
      hair:'<path d="M19 43c-4-20 6-32 21-32 14 0 23 12 18 31l-6-5-3-11c-8 8-17 12-30 12Z" fill="var(--navy)"/><path d="M27 44h10m5 0h10m-15 0 5 0" fill="none" stroke="var(--navy)" stroke-width="2.5"/>',
      prop:'<path d="M53 67 65 49" stroke="var(--navy)" stroke-width="5" stroke-linecap="round"/><path d="M69 17h23a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4h-8l-7 6v-6h-8a4 4 0 0 1-4-4V21a4 4 0 0 1 4-4Z" fill="var(--white)" stroke="var(--navy)" stroke-width="2.5"/><path d="M74 27h13m-13 6h8" stroke="var(--navy)" stroke-width="2" stroke-linecap="round"/>'
    },
    progress:{
      hair:'<path d="M21 43c-2-18 6-29 20-29 13 0 22 10 18 27l-6-4-4-8-7 7-7-7-7 8-7-2Z" fill="var(--navy)"/>',
      prop:'<path d="m53 70 11-20" stroke="var(--navy)" stroke-width="5" stroke-linecap="round"/><path d="M67 69V52h7v17m4 0V40h7v29m4 0V27h7v42" fill="var(--white)" stroke="var(--navy)" stroke-width="2.5" stroke-linejoin="round"/><path d="m68 35 8-7 6 3 9-10" fill="none" stroke="var(--navy)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>'
    },
    offline:{
      hair:'<path d="M18 44c-4-19 6-32 22-32 14 0 22 12 18 31l-7-5-2-10-7 7-7-7-8 9-8-2Z" fill="var(--navy)"/><path d="M54 33c11 4 10 19 2 24" fill="none" stroke="var(--navy)" stroke-width="3"/>',
      prop:'<path d="M49 68 65 61" stroke="var(--navy)" stroke-width="5" stroke-linecap="round"/><path d="M62 57c10-4 19-4 30 0v22c-11-4-20-4-30 0-10-4-18-4-28 0V57c10-4 18-4 28 0Z" fill="var(--white)" stroke="var(--navy)" stroke-width="2.5" stroke-linejoin="round"/><path d="M62 58v20m-20-14 12 2m18-2 12-2" stroke="var(--navy)" stroke-width="2"/>'
    },
    mathematics:{
      hair:'<path d="M20 43c-3-17 5-30 20-30 14 0 22 10 19 29l-6-5-3-9-6 7-7-7-7 8-8-2Z" fill="var(--navy)"/>',
      prop:'<path d="M51 72 63 58" stroke="var(--navy)" stroke-width="5" stroke-linecap="round"/><rect x="67" y="25" width="27" height="42" rx="4" fill="var(--white)" stroke="var(--navy)" stroke-width="2.5"/><rect x="72" y="31" width="17" height="8" rx="1" fill="var(--yellow)" stroke="var(--navy)" stroke-width="1.5"/><circle cx="75" cy="47" r="2" fill="var(--navy)"/><circle cx="83" cy="47" r="2" fill="var(--navy)"/><circle cx="75" cy="55" r="2" fill="var(--navy)"/><circle cx="83" cy="55" r="2" fill="var(--navy)"/>'
    },
    reading:{
      hair:'<path d="M20 44c-3-18 6-31 20-31 14 0 22 11 18 29l-6-4-3-10-6 7-7-7-7 8-8-2Z" fill="var(--navy)"/>',
      prop:'<path d="M55 68 66 59" stroke="var(--navy)" stroke-width="5" stroke-linecap="round"/><path d="M63 56c10-4 19-4 30 0v23c-11-4-20-4-30 0-10-4-18-4-28 0V56c10-4 18-4 28 0Z" fill="var(--white)" stroke="var(--navy)" stroke-width="2.5" stroke-linejoin="round"/><path d="M63 57v21m-19-14 12 2m14-2 15-2" stroke="var(--navy)" stroke-width="2"/>'
    },
    junior:{
      hair:'<path d="M20 44c-3-17 5-30 20-30 14 0 22 11 18 28l-6-5-2-8-6 7-6-7-7 8-8-2Z" fill="var(--navy)"/>',
      prop:'<path d="M51 70 65 58" stroke="var(--navy)" stroke-width="5" stroke-linecap="round"/><path d="m78 25 3 8 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" fill="var(--white)" stroke="var(--navy)" stroke-width="2"/>'
    },
    intermediate:{
      hair:'<path d="M19 43c-3-19 6-31 21-31 15 0 23 12 18 31l-5-4-4-10c-7 7-17 11-30 11Z" fill="var(--navy)"/>',
      prop:'<path d="M50 71 64 58" stroke="var(--navy)" stroke-width="5" stroke-linecap="round"/><rect x="68" y="27" width="25" height="34" rx="3" fill="var(--white)" stroke="var(--navy)" stroke-width="2.5"/><path d="M74 36h13m-13 7h13m-13 7h8" stroke="var(--navy)" stroke-width="2" stroke-linecap="round"/>'
    },
    senior:{
      hair:'<path d="M18 44c-4-20 6-32 22-32 15 0 23 11 18 30-4-2-7-6-9-12-8 8-18 12-31 14Z" fill="var(--navy)"/>',
      prop:'<path d="M50 71 65 57" stroke="var(--navy)" stroke-width="5" stroke-linecap="round"/><path d="M69 27h23v36H69z" fill="var(--white)" stroke="var(--navy)" stroke-width="2.5"/><path d="M75 36h11m-11 7h11m-11 7h8" stroke="var(--navy)" stroke-width="2" stroke-linecap="round"/>'
    },
    success:{
      hair:'<path d="M20 43c-3-17 5-30 20-30 14 0 22 11 18 28l-6-5-2-8-6 7-6-7-7 8-8-2Z" fill="var(--navy)"/>',
      prop:'<path d="M50 70 65 54" stroke="var(--navy)" stroke-width="5" stroke-linecap="round"/><rect x="68" y="24" width="27" height="38" rx="4" fill="var(--white)" stroke="var(--navy)" stroke-width="2.5"/><path d="m74 43 5 5 10-12" fill="none" stroke="var(--navy)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
    },
    review:{
      hair:'<path d="M19 43c-4-19 6-31 21-31 15 0 23 12 18 30l-6-5-3-9-7 8-7-7-7 8-8-2Z" fill="var(--navy)"/>',
      prop:'<path d="M50 70 64 56" stroke="var(--navy)" stroke-width="5" stroke-linecap="round"/><rect x="68" y="24" width="27" height="39" rx="4" fill="var(--white)" stroke="var(--navy)" stroke-width="2.5"/><path d="M74 34h14m-14 7h14m-14 7h10" stroke="var(--navy)" stroke-width="2" stroke-linecap="round"/>'
    }
  };
  if(kind==="tiers"){
    return `<svg class="character-illustration" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><circle cx="50" cy="50" r="47" fill="var(--yellow)" opacity=".38"/><path d="M7 91c1-12 7-19 16-19s15 7 16 19m6 0c1-18 8-27 18-27s17 9 18 27m2 0c1-12 6-19 14-19s13 7 14 19" fill="var(--navy)" stroke="var(--navy)" stroke-width="2"/><circle cx="23" cy="53" r="12" fill="var(--yellow)" stroke="var(--navy)" stroke-width="2"/><circle cx="56" cy="42" r="15" fill="var(--yellow)" stroke="var(--navy)" stroke-width="2"/><circle cx="86" cy="53" r="12" fill="var(--yellow)" stroke="var(--navy)" stroke-width="2"/><path d="M11 52c-1-10 4-16 12-16s13 6 12 16l-6-4-6-5-6 5zm31-10c-1-12 5-20 14-20s16 8 14 20l-7-5-7-7-8 7zm32 10c-1-10 4-16 12-16s13 6 12 16l-7-4-5-5-6 5z" fill="var(--navy)"/><circle cx="19" cy="54" r="1.5" fill="var(--black)"/><circle cx="27" cy="54" r="1.5" fill="var(--black)"/><circle cx="51" cy="43" r="1.7" fill="var(--black)"/><circle cx="61" cy="43" r="1.7" fill="var(--black)"/><circle cx="82" cy="54" r="1.5" fill="var(--black)"/><circle cx="90" cy="54" r="1.5" fill="var(--black)"/><path d="M20 59c2 2 4 2 6 0m26-8c3 3 7 3 9 0m25 8c2 2 4 2 6 0" fill="none" stroke="var(--black)" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  }
  const person=students[kind]||students.video;
  const glasses=kind==="teacher"?'<rect x="25" y="37" width="12" height="8" rx="3" fill="none" stroke="var(--navy)" stroke-width="2"/><rect x="40" y="37" width="12" height="8" rx="3" fill="none" stroke="var(--navy)" stroke-width="2"/><path d="M37 40h3" stroke="var(--navy)" stroke-width="2"/>':"";
  return `<svg class="character-illustration" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><circle cx="50" cy="50" r="47" fill="var(--yellow)" opacity=".38"/><ellipse cx="39" cy="92" rx="27" ry="4" fill="var(--navy)" opacity=".16"/><path d="M11 91c2-20 12-30 28-30s26 10 28 30" fill="var(--navy)" stroke="var(--navy)" stroke-width="2"/><path d="M29 59v10l10 8 10-8V59" fill="var(--white)" stroke="var(--navy)" stroke-width="2"/><circle cx="23" cy="43" r="5" fill="var(--yellow)" stroke="var(--navy)" stroke-width="2"/><circle cx="55" cy="43" r="5" fill="var(--yellow)" stroke="var(--navy)" stroke-width="2"/><ellipse cx="39" cy="42" rx="16" ry="20" fill="var(--yellow)" stroke="var(--navy)" stroke-width="2.5"/>${person.hair}<circle cx="33" cy="44" r="1.8" fill="var(--black)"/><circle cx="45" cy="44" r="1.8" fill="var(--black)"/><path d="M34 51c3 3 7 3 10 0" fill="none" stroke="var(--black)" stroke-width="1.7" stroke-linecap="round"/>${glasses}${person.prop}</svg>`;
}

const SCHOOL_THEMES={
  warm:{navy:"#4B3028",yellow:"#F28E76"}
};
function applyTheme(name){
  const selected=SCHOOL_THEMES[name]?name:"warm",theme=SCHOOL_THEMES[selected];
  document.documentElement.dataset.theme=selected;
  document.documentElement.style.setProperty("--navy",theme.navy);
  document.documentElement.style.setProperty("--yellow",theme.yellow);
  try{store.set("sean_school_theme",selected)}catch{}
  document.querySelectorAll("[data-theme-choice]").forEach(button=>{
    const active=button.dataset.themeChoice===selected;
    button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));
  });
}
applyTheme("warm");

function landing() {
  landingObserver?.disconnect();
  app.innerHTML = `
  <div class="shell public-site">
    <header class="topbar"><div class="topbar-inner">
      <a class="brand" href="#"><span class="brand-mark"><img class="school-logo" src="/assets/sean-school-logo.svg" alt="" /></span><span>Sean Online School</span></a>
      <nav class="nav-links" id="navLinks" aria-label="Main navigation">
        <a href="#about">Our approach</a>
        <a href="#subjects">Subjects</a>
        <a href="#how">How it works</a>
        <a href="#faq">FAQs</a>
        <a href="#portals">Student portal</a>
        <button class="btn btn-primary nav-enrol" data-action="register">Student enrolment</button>
      </nav>
      <button class="menu-btn" data-action="menu" aria-label="Open navigation" aria-expanded="false"><span class="burger-icon"><i></i><i></i><i></i></span></button>
    </div></header>
    <section class="hero" aria-labelledby="home-title">
      <div class="container hero-inner">
        <div class="hero-copy">
          <h1 id="home-title">Big ideas start with <span>curious minds.</span></h1>
          <p>Give every child room to explore, ask questions and grow. Engaging lessons, thoughtful teachers and learning that makes sense.</p>
          <div class="hero-actions">
            <button class="btn btn-primary" data-action="register">Start learning</button>
            <a class="btn btn-outline" href="#subjects">Explore subjects</a>
          </div>
          <div class="hero-trust"><span>Made for growing minds, ages 5–16</span></div>
        </div>
        <div class="hero-visual">
          <img src="https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1500&q=88" alt="Children learning together in a bright classroom" fetchpriority="high">
          <div class="visual-caption"><span class="caption-mark">S</span><span><strong>Learn at your own pace</strong><small>Curiosity looks good on you.</small></span></div>
        </div>
      </div>
    </section>
    <section class="portal-access" id="portals" aria-labelledby="portals-title">
      <div class="container">
        <div class="portal-access-heading">
          <div><div class="eyebrow">Student access</div><h2 id="portals-title">Your learning space</h2><p>Sign in to continue learning or enrol as a new student.</p></div>
        </div>
        <div class="portal-access-grid">
          <article class="portal-access-card portal-student">
            <span class="portal-index">01</span><div class="portal-access-copy"><h3>Student portal</h3><p>Open your lessons, assignments, grades and teacher messages.</p></div>
            <button class="btn btn-primary" data-action="student-login">Student sign in</button>
          </article>
          <article class="portal-access-card portal-enrol">
            <span class="portal-index">02</span><div class="portal-access-copy"><h3>New student enrolment</h3><p>Create a student profile and complete the school registration process.</p></div>
            <button class="btn btn-outline" data-action="register">Create student account</button>
          </article>
        </div>
      </div>
    </section>
    <section class="section" id="about"><div class="container"><div class="section-head"><div class="eyebrow">Why Sean School</div><h2>Learning that grows with every child</h2><p>A supportive online and offline experience built for curious young minds.</p></div><div class="feature-grid">
      ${feature("video","YouTube video lessons","Teachers can add videos that play inside each lesson, with a direct YouTube link too.")}${feature("practice","Interactive practice","Immediate quiz feedback builds confidence and mastery.")}${feature("teacher","Teacher support","Ask questions and receive meaningful help from teachers.")}${feature("progress","Visible progress","Simple dashboards make growth easy to understand.")}${feature("tiers","Age-adaptive learning","Content is tailored for Junior, Intermediate, and Senior learners.")}${feature("offline","Offline ready","Teachers can keep learning records working without internet.")}</div></div></section>
    <section class="section alt" id="subjects"><div class="container"><div class="section-head"><div class="eyebrow">Our subjects</div><h2>Build strong foundations</h2></div><div class="subject-grid">
      <article class="subject-card math"><div class="character-icon">${characterIllustration("mathematics")}</div><h3>Mathematics</h3><p>From number sense to algebra, geometry and quantitative reasoning.</p><button type="button" class="text-button subject-quiz-trigger" data-quiz-subject="Mathematics">Explore maths</button></article>
      <article class="subject-card english"><div class="character-icon">${characterIllustration("reading")}</div><h3>English Language</h3><p>Grammar, reading, vocabulary and confident composition skills.</p><button type="button" class="text-button subject-quiz-trigger" data-quiz-subject="English Language">Explore English</button></article>
      <article class="subject-card"><div class="character-icon">${characterIllustration("video")}</div><h3>Basic Science</h3><p>Discover living things, matter, energy and the world around us through practical science.</p><button type="button" class="text-button subject-quiz-trigger" data-quiz-subject="Basic Science">Explore science</button></article>
      <article class="subject-card"><div class="character-icon">${characterIllustration("progress")}</div><h3>Computer Studies</h3><p>Build digital confidence with computer fundamentals, safe technology use and problem-solving.</p><button type="button" class="text-button subject-quiz-trigger" data-quiz-subject="Computer Studies">Explore computing</button></article>
      <article class="subject-card"><div class="character-icon">${characterIllustration("teacher")}</div><h3>Social Studies</h3><p>Understand communities, culture, citizenship and how people live and work together.</p><button type="button" class="text-button subject-quiz-trigger" data-quiz-subject="Social Studies">Explore social studies</button></article>
      <article class="subject-card"><div class="character-icon">${characterIllustration("tiers")}</div><h3>Three learning tiers</h3><p>Purpose-built experiences for ages 5–8, 9–12 and 13–16.</p><a href="#how" class="text-button">View age groups</a></article>
    </div></div></section>
    <section class="section" id="how"><div class="container"><div class="section-head"><div class="eyebrow">How learning works</div><h2>A simple path to progress</h2></div><div class="steps-grid">
      <article class="step-card"><div class="step-number">01</div><h3>Learn</h3><p>Watch structured video explanations at your own pace.</p></article><article class="step-card"><div class="step-number">02</div><h3>Practise</h3><p>Complete quick checks and receive immediate feedback.</p></article><article class="step-card"><div class="step-number">03</div><h3>Grow</h3><p>Submit assignments and track teacher-graded progress.</p></article></div></div></section>
    <section class="section alt" id="tiers"><div class="container"><div class="tier-grid"><article class="tier-card junior"><div class="character-icon">${characterIllustration("junior")}</div><h3>Junior</h3><p>Ages 5–8 · Large interactions, guided phonics and foundational numeracy.</p></article><article class="tier-card intermediate"><div class="character-icon">${characterIllustration("intermediate")}</div><h3>Intermediate</h3><p>Ages 9–12 · Structured fractions, grammar and clear writing foundations.</p></article><article class="tier-card senior"><div class="character-icon">${characterIllustration("senior")}</div><h3>Senior</h3><p>Ages 13–16 · Mature academic content across algebra and literary evaluation.</p></article></div></div></section>
    <section class="section" id="faq"><div class="container"><div class="section-head"><div class="eyebrow">Questions</div><h2>Frequently asked</h2></div><div class="faq"><details class="faq-item"><summary>How much is registration?</summary><p>The student registration fee is ₦5,000 for one-time enrollment.</p></details><details class="faq-item"><summary>Can learning continue offline?</summary><p>Teachers can save attendance, lesson notes and classes offline. Eligible learning resources must also be cached explicitly.</p></details><details class="faq-item"><summary>Who can register?</summary><p>Students can create profiles and enroll in the learning programme.</p></details></div></div></section>
    <footer class="footer"><div class="container"><div class="footer-grid">
      <div class="footer-about"><div class="brand footer-brand"><span class="brand-mark"><img class="school-logo" src="/assets/sean-school-logo.svg" alt="" /></span><span>Sean Online School</span></div><p>A thoughtful learning community helping children build strong foundations, develop confidence and make steady progress at every stage.</p><a class="footer-more" href="#about">Discover our approach</a><div class="footer-school-note"><strong>Learning with purpose.</strong><span>For students aged 5–16.</span></div></div>
      <div><h4>About the school</h4><a href="#about">Who we are</a><a href="#about">Our story</a><a href="#about">Our approach</a><a href="#how">How learning works</a><a href="#faq">Frequently asked questions</a></div>
      <div><h4>Learning resources</h4><a href="#subjects">Subjects</a><a href="#tiers">Learning stages</a><a href="#how">The learning journey</a><a href="#faq">Registration information</a><a href="#faq">Student support</a></div>
      <div><h4>Student access</h4><a href="#portals" data-action="student-login">Student portal</a><a href="#portals" data-action="register">New student enrolment</a><a href="/become-a-tutor">Become a tutor</a></div>
    </div><div class="footer-bottom"><span>© 2026 Sean Online School. All rights reserved.</span><div><a href="#faq">Privacy and account help</a><a href="#faq">Terms and policies</a><a href="#portals">Portal access</a></div></div></div></footer>
  </div>`;
  applyTheme("warm");
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    landingObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        landingObserver.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -24px 0px" });
    app.querySelectorAll(".hero-inner > div, .section-head, .feature-card, .subject-card, .step-card, .tier-card, .faq-item, .cta")
      .forEach((element, index) => {
        element.classList.add("reveal-on-scroll");
        element.style.setProperty("--reveal-delay", `${index % 3 * 85}ms`);
        landingObserver.observe(element);
      });
  }
}

let pageMotionObserver,appMotionMutationObserver;
function initAppMotion(){
  if(!("IntersectionObserver" in window)||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  pageMotionObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{
    if(entry.isIntersecting){entry.target.classList.add("is-motion-visible");pageMotionObserver.unobserve(entry.target)}
  }),{threshold:.08,rootMargin:"0px 0px -18px 0px"});
  const selector=".panel,.stat-card,.lesson-card,.welcome,.auth-card,.profile-summary,.assignment-card,.upcoming-class,.subject-progress-item,.teacher-match-row";
  const observe=node=>{
    if(!(node instanceof Element))return;
    const add=el=>{if(!el.classList.contains("reveal-on-scroll")&&!el.classList.contains("motion-reveal")){el.classList.add("motion-reveal");pageMotionObserver.observe(el)}};
    if(node.matches(selector))add(node);
    node.querySelectorAll?.(selector).forEach(add);
  };
  observe(app);
  appMotionMutationObserver=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(observe)));
  appMotionMutationObserver.observe(app,{childList:true,subtree:true});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initAppMotion,{once:true});else initAppMotion();


const quizSubjects=["Mathematics","English Language","Basic Science","Computer Studies","Social Studies"];
let activeSubjectQuiz=null;
function quizQuestionSet(subject,age){
  const band=age<=4?0:age<=8?1:age<=12?2:3;
  const banks={
    "Mathematics":[
      [["A pattern goes 2, 4, 6, __. Which number belongs next?","8",["7","9","10"]],["You have 3 red blocks and 2 blue blocks. How many blocks are there altogether?","5",["4","6","7"]],["A shape has 3 straight sides. What is it?","Triangle",["Square","Circle","Rectangle"]],["There are 5 birds on a fence. Two fly away. How many remain?","3",["2","4","7"]],["Which group has exactly four objects?","Four buttons",["Three buttons","Five buttons","Six buttons"]]],
      [["A number machine adds 4. It changes 7 into 11. What will it change 13 into?","17",["16","18","19"]],["Find the missing number: 5, 10, 15, __, 25.","20",["18","21","30"]],["A rectangle is 6 cm long and 3 cm wide. What is its perimeter?","18 cm",["9 cm","12 cm","20 cm"]],["Ada has 24 beads. She puts the same number into 4 bags. How many go in each bag?","6",["4","5","8"]],["Double a number, then add 3. The answer is 15. What was the number?","6",["5","7","9"]]],
      [["A sequence follows “multiply by 2, then subtract 1”: 3, 5, 9, 17, __. What comes next?","33",["31","34","35"]],["A shop reduces a ₦4,000 bag by 25%. What is the new price?","₦3,000",["₦2,500","₦3,250","₦3,500"]],["A rectangle has an area of 48 cm² and a width of 6 cm. What is its length?","8 cm",["6 cm","7 cm","12 cm"]],["Three friends share 2 pizzas equally. What fraction does each receive?","2/3",["1/2","3/2","1/3"]],["A bus travels 150 km in 3 hours at a steady speed. How far in 5 hours?","250 km",["200 km","225 km","300 km"]]],
      [["A sequence follows n² + 1: 2, 5, 10, 17, __. What is next?","26",["24","25","28"]],["A phone costs ₦48,000 after a 20% discount. What was its original price?","₦60,000",["₦52,000","₦57,600","₦62,000"]],["Solve: 3(2x − 4) = 24.","x = 6",["x = 4","x = 5","x = 8"]],["A tank is 3/5 full. Adding 24 litres fills it. What is its capacity?","60 litres",["40 litres","48 litres","72 litres"]],["A fair die is rolled once. What is the probability of getting a number greater than 4?","1/3",["1/6","1/2","2/3"]]]
    ],
    "English Language":[
      [["Which sentence shows that a character is curious?","She opened the box to discover what was inside.",["She put the box away without looking.","She forgot where the box was.","The box was made of wood."]],["Which word rhymes with “light”?","bright",["late","little","laugh"]],["Which word names a person, place or thing?","school",["quickly","jump","gentle"]],["“Tunde clutched his umbrella as dark clouds gathered.” What might happen next?","It may rain.",["The sun will become brighter.","The umbrella will disappear.","The clouds will turn into birds."]],["Which word means the opposite of “generous”?","selfish",["kind","helpful","giving"]]],
      [["Mina checked the map twice before choosing the narrow path. What does this suggest?","She is careful before making decisions.",["She dislikes walking.","She cannot read a map.","She wants to get lost."]],["Choose the correctly punctuated sentence.","“Where are you going?” asked Kemi.",["“Where are you going”? asked Kemi.","Where are you going, asked Kemi?","“Where are you going.” asked Kemi"]],["Which word is closest in meaning to “reluctant”?","unwilling",["excited","certain","careless"]],["A paragraph explains how bees move pollen between flowers. What is its main purpose?","To explain how bees help plants reproduce.",["To describe how honey tastes.","To tell a fictional bee adventure.","To compare bees with butterflies."]],["Which sentence uses “their” correctly?","The pupils packed their books.",["Their going to the library.","The books are over their.","I think their is a mistake."]]],
      [["A city is described as “awake long after midnight”. Which technique is used?","Personification",["Alliteration","Rhyme","Onomatopoeia"]],["Which sentence is in the passive voice?","The science project was completed by the team.",["The team completed the science project.","The team is completing its project.","The team will complete the project."]],["A writer omits evidence that disagrees with an argument. What should a reader question?","Whether the writer presents a balanced view.",["Whether the title is short enough.","Whether every paragraph has a full stop.","Whether the sources use the same font."]],["“The experiment was repeated; __, the results remained inconsistent.”","however",["therefore","for example","similarly"]],["What best shows that a character has changed?","Their actions near the end differ from their earlier behaviour.",["The story uses a longer chapter.","The character’s name appears often.","The setting is described in detail."]]],
      [["A policy is called “a double-edged sword”. What does this imply?","It has both benefits and drawbacks.",["It is designed for fighting.","It has only positive effects.","It is impossible to understand."]],["Which statement is an inference?","The character probably regrets leaving.",["The train left at six o’clock.","The platform was crowded.","The character carried a blue bag."]],["What is the role of a counterclaim in an argument?","It presents an opposing position the writer can address.",["It repeats the introduction word for word.","It lists unrelated background details.","It replaces the conclusion."]],["Choose the sentence with correct subject–verb agreement.","Neither the coach nor the players were ready.",["Neither the coach nor the players was ready.","Neither the coach or the players were ready.","Neither coach nor players is ready yesterday."]],["A source uses emotional language but no verifiable evidence. What should you do?","Check its claims against reliable independent sources.",["Accept it because it sounds confident.","Share it before checking.","Assume emotion proves the claim."]]]
    ],
    "Basic Science":[
      [["A plant near a window bends towards sunlight. Why?","It grows towards light.",["It moves away from water.","The window pulls it.","The soil pushes the stem."]],["Which material lets light pass through clearly?","Clear glass",["Wood","Cardboard","Stone"]],["What happens when ice is left in a warm room?","It melts into liquid water.",["It turns into sand.","It becomes heavier ice.","It disappears without changing."]],["Which body part pumps blood around the body?","Heart",["Lungs","Stomach","Kidney"]],["Two objects are the same size, but one is heavier. What can you conclude?","They have different masses.",["They must have the same mass.","The heavier one must be hollow.","Size always determines mass."]]],
      [["Two plants get equal water, but one is kept in darkness. What is being tested?","The effect of light on plant growth.",["The effect of water on soil colour.","The effect of pot size on temperature.","The effect of sound on roots."]],["Why does a metal spoon feel colder than a wooden spoon in the same room?","Metal transfers heat away from your hand faster.",["Metal is always below freezing.","Wood creates heat.","The spoons have different temperatures."]],["Which change suggests a chemical reaction?","A new gas forms when two substances are mixed.",["Ice changes shape.","Water evaporates.","Sugar dissolves in water."]],["A cyclist travels 60 metres in 10 seconds. What is the average speed?","6 m/s",["5 m/s","10 m/s","60 m/s"]],["Why do we see lightning before hearing thunder?","Light travels much faster than sound.",["Thunder happens before lightning.","Sound cannot travel outdoors.","Lightning is closer to the ground."]]],
      [["A student tests fertiliser’s effect on plant height. Which variable should stay the same?","The amount of water each plant receives.",["The amount of fertiliser.","The final height of each plant.","The result the student expects."]],["Grass → grasshopper → frog → snake. If frogs decrease, what may happen first?","Grasshoppers may increase.",["Grass may disappear immediately.","Snakes will become herbivores.","Grasshoppers will stop eating."]],["Why do antibiotics treat many bacterial infections but not ordinary viral infections?","They target structures or processes found in bacteria.",["Viruses are always larger than bacteria.","Viruses contain no genetic material.","Antibiotics only work in cold weather."]],["A 2 kg object accelerates at 3 m/s². What net force acts on it?","6 N",["1.5 N","5 N","9 N"]],["A liquid changes into gas at its surface below boiling point. What is this called?","Evaporation",["Condensation","Freezing","Deposition"]]],
      [["Why repeat an experiment five times if similar results are obtained?","It improves confidence that the result is repeatable.",["It guarantees the hypothesis is true.","It removes the need for controls.","It proves no other explanation is possible."]],["A red blood cell is placed in pure water. What is likely to happen?","Water enters the cell and it may swell.",["Water leaves the cell and it shrinks.","No water crosses the membrane.","The cell becomes a nerve cell."]],["Which process transfers energy from the Sun to green plants?","Photosynthesis",["Respiration","Fermentation","Decomposition"]],["A circuit has a 12 V battery and a 4 Ω resistor. What current flows?","3 A",["0.33 A","8 A","48 A"]],["Why can greater surface area speed up a solid’s reaction with a liquid?","More particles are exposed for collisions.",["The solid becomes heavier.","The liquid stops moving.","The reaction loses all activation energy."]]]
    ],
    "Computer Studies":[
      [["A set of ordered steps that tells a computer how to solve a problem is called…","An algorithm",["A wallpaper","A password hint","A speaker"]],["A stranger online asks for your home address. What is safest?","Do not share it; tell a trusted adult.",["Send it immediately.","Post it publicly.","Ask the stranger to keep it secret."]],["A keyboard is mainly used to…","enter text and commands.",["display pictures.","print documents.","connect to Wi-Fi by itself."]],["Which item is a file rather than a physical computer part?","A saved document",["A monitor","A mouse","A keyboard"]],["What should you do before closing an edited document?","Save your changes.",["Switch off the screen only.","Delete the file.","Remove the keyboard."]]],
      [["An algorithm repeats “move forward” four times, then turns right. How many forward moves?","4",["3","5","Right"]],["Which password is strongest?","River!Lamp82Cloud",["password123","12345678","qwerty"]],["What does the S in HTTPS generally indicate?","The connection is encrypted.",["The website is always honest.","The page has no adverts.","The site cannot contain mistakes."]],["Which data type best stores a learner’s age as a whole number?","Integer",["Boolean","Image","Audio"]],["A message says you won a prize and must click a strange link. What is safest?","Avoid the link and verify the message independently.",["Enter your password to claim it.","Forward it to everyone.","Download the attachment first."]]],
      [["A loop repeats while a condition is true. What if the condition never becomes false?","The loop may run indefinitely.",["The program must stop after one turn.","The computer deletes the code.","The loop becomes a variable."]],["A database repeats customer addresses in every order row. What problem can result?","Update anomalies and duplicated data.",["Faster data accuracy automatically.","Stronger encryption.","A guaranteed reduction in storage."]],["What is the binary representation of decimal 10?","1010",["1001","1100","1110"]],["What is the main purpose of an if/else statement?","Choose between actions based on a condition.",["Repeat an action a fixed number of times.","Store a picture.","Connect two monitors."]],["Why test software with unexpected inputs?","To discover errors and improve reliability.",["To make the program longer.","To avoid documenting code.","To guarantee every user behaves identically."]]],
      [["A sorting algorithm compares adjacent values and swaps them when out of order. Which is it?","Bubble sort",["Binary search","Depth-first search","Hashing"]],["A website stores passwords as plain text. What is the principal risk?","A breach could expose users’ actual passwords.",["The website will load too quickly.","Users cannot change usernames.","The server automatically encrypts values."]],["A search algorithm halves a sorted search space each step. What is its time complexity?","O(log n)",["O(n²)","O(n)","O(2ⁿ)"]],["A program crashes when given text instead of a number. What improvement is appropriate?","Validate input and handle invalid data safely.",["Remove all error messages.","Assume every user enters correctly.","Store every input as an image."]],["Why is a database index useful for a frequently searched column?","It can reduce how much data the database scans.",["It encrypts every row automatically.","It prevents all duplicate records.","It replaces the need for backups."]]]
    ],
    "Social Studies":[
      [["Two classmates want the same game at once. What is fairest?","Take turns and agree on a fair order.",["One person should always keep it.","Hide the game from the other person.","Argue until someone gives up."]],["Why do communities need rules?","To help people live and work together safely.",["To stop people helping each other.","To make every person identical.","To prevent children from learning."]],["A neighbour carries a heavy box. What is helpful?","Offer help if it is safe to do so.",["Laugh and walk away.","Push the box without asking.","Tell others to ignore them."]],["Which service is mainly provided by a public hospital?","Healthcare",["Road construction","Postal delivery","Waste collection"]],["Why listen when someone has a different opinion?","It helps you understand another point of view.",["You must always agree.","It ends every disagreement.","It proves the other person is correct."]]],
      [["A community votes to repair the road used by the most people first. What principle is shown?","A shared decision based on community needs.",["Giving every resource to one household.","Avoiding public discussion.","Choosing without considering evidence."]],["Why do governments collect taxes?","To fund public services and infrastructure.",["To pay only for private shopping.","To stop citizens from working.","To replace every community organisation."]],["A rumour spreads about a neighbour. What is responsible?","Do not spread it; check facts and respect privacy.",["Repeat it to more people.","Post it online as a warning.","Assume it is true because it is popular."]],["Which action is civic participation?","Taking part in a community meeting.",["Damaging public property.","Ignoring local decisions.","Preventing others from voting."]],["A family moves to a new town. What can help them integrate?","Learning local customs and joining community activities.",["Refusing to speak to neighbours.","Expecting everyone to change for them.","Avoiding all public spaces."]]],
      [["A town market floods every rainy season. Which response addresses the cause?","Improve drainage and manage waste blocking waterways.",["Move all stalls without a plan.","Tell traders to ignore the water.","Paint the market buildings."]],["Why is an independent judiciary important in a democracy?","It can interpret the law without improper influence.",["It writes every party’s manifesto.","It replaces elected representatives.","It controls all private businesses."]],["A survey receives responses only from one neighbourhood. What is its weakness?","The sample may not represent the whole community.",["It must be accurate because it has answers.","Questions automatically become biased.","Results cannot contain numbers."]],["How can rapid urbanisation pressure public services?","More people may need housing, transport, water and healthcare.",["It guarantees fewer people use roads.","It removes the need for schools.","It makes public planning unnecessary."]],["A journalist publishes an allegation without checking it. What is at risk?","An informed public debate based on reliable information.",["The right to education only.","The separation of weather and climate.","The freedom to choose a hobby."]]],
      [["A policy raises average income but displaces a vulnerable community. What should evaluation consider?","Economic benefits and how social costs are distributed.",["Only the average income figure.","Only the number of new buildings.","Whether the policy has a short name."]],["Why can independent media limit abuse of power?","It can investigate decisions and inform the public.",["It replaces the courts.","It makes elections unnecessary.","It prevents citizens from disagreeing."]],["A country relies on one supplier for a vital food crop. A global price shock causes shortages. What builds resilience?","Diversify supply and strengthen sustainable local production.",["Depend permanently on one supplier.","Stop collecting agricultural data.","Ignore storage and transport infrastructure."]],["A survey reports 70% support, but only 20 people responded from a city of one million. What is the strongest criticism?","The sample is too small to represent the city confidently.",["Percentages cannot be used in surveys.","Every small survey is automatically false.","The proposal must be unpopular."]],["Two groups disagree over land use. What process is most likely to last?","Evidence-based negotiation that includes affected groups and legal rights.",["Allow the stronger group to decide alone.","Ignore the dispute until it grows.","Publish claims without hearing either side."]]]
    ]
  };
  return (banks[subject][band]||banks[subject][3]).map(row=>({question:row[0],answer:row[1],choices:[row[1],...row[2]].sort(()=>Math.random()-.5)}));
}
function openSubjectQuiz(subject){
  if(!quizSubjects.includes(subject))return;
  activeSubjectQuiz={subject:subject,age:null,questions:[],answers:[],step:"age"};
  const m=modal("A little learning challenge",'<div class="quiz-intro"><span class="quiz-kicker">FIVE QUESTIONS · THINK IT THROUGH</span><h3>'+escapeHTML(subject)+'</h3><p>Choose your age. We’ll set a challenge that tests reasoning, not just memorisation.</p><div class="field"><label for="quizAge">How old are you?</label><select id="quizAge" required><option value="">Choose your age</option>'+Array.from({length:16},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+' '+(i===0?"year":"years")+' old</option>').join("")+'</select></div><button class="btn btn-primary" id="quizStart" style="width:100%">Start my challenge</button></div>');
  $("#quizStart").onclick=()=>{
    const age=Number($("#quizAge").value);
    if(!Number.isInteger(age)||age<1||age>16){toast("Choose your age to get started.");return}
    activeSubjectQuiz.age=age;
    activeSubjectQuiz.questions=quizQuestionSet(subject,age);
    activeSubjectQuiz.answers=[];
    renderSubjectQuizQuestion(m,0);
  };
}
function renderSubjectQuizQuestion(m,index){
  const q=activeSubjectQuiz.questions[index],letters=["A","B","C","D"];
  m.querySelector(".modal-body").innerHTML='<div class="quiz-progress"><div><span>QUESTION '+(index+1)+' OF 5</span><strong>'+Math.round((index+1)/5*100)+'%</strong></div><div class="quiz-progress-track"><i style="width:'+((index+1)/5*100)+'%"></i></div></div><div class="quiz-question"><span class="quiz-kicker">'+escapeHTML(activeSubjectQuiz.subject)+' · AGE '+activeSubjectQuiz.age+'</span><h3>'+escapeHTML(q.question)+'</h3><div class="quiz-options">'+q.choices.map((choice,i)=>'<button type="button" class="quiz-answer" data-quiz-answer="'+i+'"><span>'+letters[i]+'</span>'+escapeHTML(choice)+'</button>').join("")+'</div></div><div class="quiz-footnote">Your answer is saved for this challenge. Keep thinking carefully.</div>';
  m.querySelectorAll("[data-quiz-answer]").forEach((button,i)=>button.onclick=()=>{
    if(activeSubjectQuiz.answers[index]!==undefined)return;
    activeSubjectQuiz.answers[index]=q.choices[i]===q.answer;
    button.classList.add("is-selected");
    m.querySelectorAll("[data-quiz-answer]").forEach(other=>{other.disabled=true});
    const next=document.createElement("button");
    next.type="button";next.className="btn btn-primary quiz-next";next.textContent=index===4?"Unlock my results":"Next question";
    m.querySelector(".modal-body").appendChild(next);
    next.onclick=()=>index===4?renderSubjectQuizResults(m):renderSubjectQuizQuestion(m,index+1);
  });
}
function renderSubjectQuizResults(m){
  const score=activeSubjectQuiz.answers.filter(Boolean).length;
  activeSubjectQuiz.pendingScore=score;
  m.querySelector(".modal-body").innerHTML='<div class="quiz-results"><span class="quiz-kicker">YOUR CHALLENGE IS COMPLETE</span><h3>Your result is ready.</h3><p>You’ve completed all five '+escapeHTML(activeSubjectQuiz.subject)+' questions. Create your student account to unlock your score, feedback and recommended next steps.</p><div class="quiz-result-note"><strong>One more step.</strong><br>Register for Sean Online School to view your result. Already have an account? Sign in to unlock it.</div><button type="button" class="btn btn-primary" id="quizRegister" style="width:100%">Register now to view my result</button><button type="button" class="text-button quiz-register" id="quizSignIn">Already registered? Sign in</button></div>';
  $("#quizRegister").onclick=()=>{m.remove();location.hash="#register"};
  $("#quizSignIn").onclick=()=>{m.remove();location.hash="#login"};
}
function showUnlockedQuizResult(){
  if(!activeSubjectQuiz||!Number.isInteger(activeSubjectQuiz.pendingScore)||state.user?.role!=="Student")return;
  const quiz=activeSubjectQuiz;activeSubjectQuiz=null;
  const tier=quiz.age<=8?"Junior":quiz.age<=12?"Intermediate":"Senior",score=quiz.pendingScore;
  const m=modal("Your challenge result",'<div class="quiz-results"><div class="quiz-score-ring"><strong>'+score+'<small>/5</small></strong></div><span class="quiz-kicker">CHALLENGE COMPLETE</span><h3>'+(score===5?"Outstanding thinking.":score>=3?"Strong effort.":"A good start.")+'</h3><p>You scored '+score+' out of 5 in '+escapeHTML(quiz.subject)+'. Your suggested learning group is '+tier+'.</p><div class="quiz-result-note">Keep building your skills with lessons and practice matched to your level.</div><button type="button" class="btn btn-primary" id="quizResultContinue" style="width:100%">Continue learning</button></div>');
  $("#quizResultContinue").onclick=()=>m.remove();
}

function feature(illustration,title,text){ return `<article class="feature-card"><div class="character-icon">${characterIllustration(illustration)}</div><h3>${title}</h3><p>${text}</p></article>`; }

function auth(mode="register",loginRole="Student") {
  let role=loginRole;
  const roleLabel=role==="Teacher"?"Teacher":role==="Operations"?"Operations":"Student";
  app.innerHTML = `<div class="auth-wrap"><aside class="auth-side"><a class="brand" href="#landing" data-action="landing"><span class="brand-mark"><img class="school-logo" src="/assets/sean-school-logo.svg" alt="" /></span><span>Sean Online School</span></a><div class="auth-side-copy"><div class="eyebrow">Sean Online School</div><h1>${role==="Teacher"&&mode==="login"?"Welcome back, teacher.":role==="Operations"&&mode==="login"?"Welcome to school operations.":"Grow with confidence."}</h1><p>${role==="Teacher"&&mode==="login"?"Sign in to manage your classes, lessons and student progress.":role==="Operations"&&mode==="login"?"Sign in with your authorised school operations account.":"Join engaging classes, build strong foundations and receive support from caring teachers."}</p></div><small>Copyright 2026 Sean Online School</small></aside><main class="auth-panel"><div class="auth-card"><button class="back-home" type="button" data-action="landing" aria-label="Back to home" title="Back to home"><span class="back-home-icon" aria-hidden="true"></span></button><div class="auth-eyebrow">${mode==="login"?roleLabel+" portal":"Student enrollment"}</div><h2>${mode==="login"?(role==="Teacher"?"Teacher sign in":role==="Operations"?"School operations sign in":"Student sign in"):"Create your student profile"}</h2><p class="auth-intro">${mode==="login"?(role==="Teacher"?"Use your approved teacher account to continue.":role==="Operations"?"Use your authorised operations account to manage the school.":"Sign in with the account used for paid enrollment."):"One-time enrollment: ₦5,000. Your account is activated only after Paystack verifies payment."}</p>
  ${mode==="register"?`<div class="role-tabs"><button type="button" class="role-tab active" data-role="Student">Student</button><button type="button" class="role-tab" data-role="Teacher">Teacher</button></div>`:""}
  <form id="authForm"><div id="authFields"></div><button class="btn btn-primary auth-submit" type="submit">${mode==="login"?(role==="Teacher"?"Sign in to teacher portal":"Sign in to student portal"):"Continue to enrollment"}</button></form><p class="auth-switch">${mode==="login"?(role==="Operations"?"Back to the school website?":"Need a student account?"):"Already have an account?"} <button class="text-button" data-action="${mode==="login"?(role==="Operations"?"landing":"register"):"student-login"}">${mode==="login"?(role==="Operations"?"Home":"Create account"):"Sign in"}</button></p></div></main></div>`;
  renderAuthFields(role,mode);
  document.querySelectorAll("[data-role]").forEach(tab=>tab.addEventListener("click",()=>{
    document.querySelectorAll("[data-role]").forEach(item=>item.classList.remove("active"));
    tab.classList.add("active");
    role=tab.dataset.role;
    renderAuthFields(role,mode);
  }));
  $("#authForm").addEventListener("submit",async e=>{
    e.preventDefault();
    const fd=new FormData(e.target);
    const email=String(fd.get("email")||"").trim();
    if(mode==="login"){
      const button=e.submitter;
      button.disabled=true;
      button.textContent="Signing in…";
      try{
        const result=await apiRequest("/api/auth/login",{method:"POST",body:JSON.stringify({email,password:String(fd.get("password")||"")})});
        if(result.role!==role){
          await apiRequest("/api/auth/logout",{method:"POST"});
          const message=role==="Teacher"?"This account is not registered as a teacher. Use Student sign in instead.":role==="Operations"?"This account does not have school operations access.":"This is not a student account. Use the correct sign-in page.";
          throw new Error(message);
        }
        if(result.role==="Student"){
          const data=await loadStudentData();
          state.user={role:result.role,...data.profile};
          student("dashboard");
          showUnlockedQuizResult();
        }else if(result.role==="Teacher"){
          const data=await loadTeacherData();
          state.user={role:result.role,...data.profile,email:result.profile.email||""};
          teacher("overview");
        }else{
          await loadOperationsData();
          state.user={role:result.role,...result.profile};
          operations();
        }
      }catch(error){
        toast(error.message);
        button.disabled=false;
        button.textContent="Sign In";
      }
    } else if(role==="Teacher"){
      const subjects=fd.getAll("subjects").map(value=>String(value));
      const button=e.submitter;
      button.disabled=true;
      button.textContent="Creating teacher profile…";
      try{
        const result=await apiRequest("/api/teacher/register",{method:"POST",body:JSON.stringify({
          name:String(fd.get("name")||"").trim(),
          email,
          password:String(fd.get("password")||""),
          subjects,
          capacity:Number(fd.get("capacity")||30)
        })});
        app.innerHTML=`<main class="auth-panel"><div class="auth-card"><h2>Teacher profile created</h2><p>${escapeHTML(result.message)}</p><button class="btn btn-primary" data-action="login">Continue to sign in</button></div></main>`;
      }catch(error){
        toast(error.message);
        button.disabled=false;
        button.textContent="Create teacher profile";
      }
    } else {
      const age=Number(fd.get("age"));
      if(!Number.isInteger(age)||age<5||age>16){toast("Enter a valid age from 5 to 16");return}
      if(age<=12&&(String(fd.get("guardian")||"").trim()===""||String(fd.get("guardianContact")||"").trim()==="")){
        toast("A guardian name and contact are required for students aged 5–12");
        return;
      }
      const subjects=fd.getAll("subjects").map(value=>String(value)).sort();
      if(!subjects.length){toast("Choose at least one learning subject");return}
      state.pendingStudent={
        name:String(fd.get("name")).trim(),
        email,
        age,
        tier:ageTier(age),
        subjects,
        guardian:String(fd.get("guardian")||"").trim(),
        guardianContact:String(fd.get("guardianContact")||"").trim(),
        school:String(fd.get("school")||"").trim()
      };
      state.pendingPassword=String(fd.get("password")||"");
      if(!state.registrationIdempotencyKey||state.registrationEmail!==email.toLowerCase()||
          JSON.stringify([...(state.registrationSubjects||[])].sort())!==JSON.stringify(subjects)){
        state.registrationIdempotencyKey=crypto.randomUUID();
        state.registrationEmail=email.toLowerCase();
        state.registrationSubjects=subjects;
        store.set("sean_registration_key",state.registrationIdempotencyKey);
        store.set("sean_registration_email",state.registrationEmail);
        store.set("sean_registration_subjects",subjects);
      }
      checkout();
    }
  });
}

function subjectChoiceField(legend,hint){
  const subjects=["Mathematics","English Language","Basic Science","Computer Studies","Social Studies"];
  return `<fieldset class="field subject-choice"><legend>${legend}</legend><p class="subject-choice-help">${hint}</p>${subjects.map(subject=>`<label class="subject-option"><input type="checkbox" name="subjects" value="${subject}"><span>${subject}</span></label>`).join("")}</fieldset>`;
}

function renderAuthFields(role,mode){
  $("#authFields").innerHTML = mode==="login"
    ? `<div class="field"><label>Email address</label><input name="email" type="email" required placeholder="you@example.com"></div><div class="field"><label>Password</label><input name="password" type="password" required minlength="8" placeholder="Enter password"></div>`
    : role==="Teacher"
      ? `<div class="field"><label>Full name</label><input name="name" required maxlength="120" placeholder="Teacher full name"></div><div class="field"><label>Email address</label><input name="email" type="email" required maxlength="254" placeholder="teacher@school.com"></div>${subjectChoiceField("Teaching subjects","Select the subjects you are qualified to teach.")}<div class="field"><label>Maximum student capacity</label><input name="capacity" type="number" min="1" max="500" value="30"></div><div class="field"><label>Password</label><input name="password" type="password" required minlength="8" maxlength="72" placeholder="At least 8 characters"></div>`
      : `<div class="field"><label>Full name</label><input name="name" required maxlength="120" placeholder="Student full name"></div><div class="field"><label>Email address</label><input name="email" type="email" required maxlength="254" placeholder="student@email.com"></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><div class="field"><label>Age</label><input name="age" type="number" min="5" max="16" required placeholder="Age 5–16"></div><div class="field"><label>School (optional)</label><input name="school" maxlength="160" placeholder="School name"></div></div>${subjectChoiceField("Choose learning subjects","Select at least one subject. You can choose both.")}<div class="field"><label>Parent or guardian name (ages 5–12)</label><input name="guardian" maxlength="120" placeholder="Guardian name"></div><div class="field"><label>Guardian contact (ages 5–12)</label><input name="guardianContact" maxlength="160" type="text" placeholder="Phone or email"></div><div class="field"><label>Password</label><input name="password" type="password" required minlength="8" maxlength="72" placeholder="At least 8 characters"></div>`;
}

function ageTier(age){ if(age<=8) return "Junior"; if(age<=12) return "Intermediate"; return "Senior"; }

function checkout(){
  const s=state.pendingStudent;
  if(!s||!state.pendingPassword){
    app.innerHTML=`<main class="auth-panel"><div class="auth-card"><h2>Continue enrollment</h2><p>For your safety, restart registration to continue. Your password is never saved in the browser.</p><button class="btn btn-primary" data-action="register">Return to registration</button></div></main>`;
    return;
  }
  app.innerHTML=`<div class="auth-wrap"><aside class="auth-side"><a class="brand" href="#landing" style="color:white"><span class="brand-mark"><img class="school-logo" src="/assets/sean-school-logo.svg" alt="" /></span><span>Sean Online School</span></a><div><div class="eyebrow">Student enrollment</div><h1>Almost ready to learn.</h1><p>Your profile is ready. Continue to Paystack's secure hosted checkout to pay the one-time registration fee.</p></div></aside><main class="auth-panel"><div class="auth-card"><button class="text-button" data-action="register"><span aria-hidden="true">←</span> Back to registration</button><h2>Review enrollment</h2><div class="payment-summary"><div style="display:flex;justify-content:space-between"><span>One-time enrollment</span><strong>₦5,000</strong></div><hr style="border:0;border-top:1px solid var(--line);margin:14px 0"><small>Student</small><div><strong>${escapeHTML(s.name)}</strong></div><small>${escapeHTML(s.email)} · ${escapeHTML(s.tier)} learner</small><small>Subjects: ${escapeHTML(s.subjects.join(", "))}</small></div><div class="demo-box"><strong>Paystack test checkout</strong><br>Test mode only. Your student account remains locked until the server verifies the exact ₦5,000 NGN payment.</div><button class="btn btn-primary" id="payBtn" style="width:100%">Continue to secure payment</button></div></main></div>`;
  $("#payBtn").onclick=async()=>{
    const button=$("#payBtn");
    button.disabled=true;
    button.textContent="Connecting to Paystack…";
    try{
      const result=await apiRequest("/api/paystack/initialize",{method:"POST",body:JSON.stringify({...s,password:state.pendingPassword,idempotencyKey:state.registrationIdempotencyKey})});
      window.location.assign(result.authorizationUrl);
    }catch(error){
      toast(error.message);
      button.disabled=false;
      button.textContent="Retry secure payment";
    }
  };
}

async function paymentCallback(retryReference=""){
  const params=new URLSearchParams(location.search);
  const reference=retryReference||params.get("reference")||params.get("trxref")||"";
  state.paymentReference=reference;
  history.replaceState(null,"",location.pathname);
  app.innerHTML=`<main class="auth-panel"><div class="auth-card"><h2>Verifying your payment</h2><p>We are checking your payment securely with Paystack. Please keep this page open.</p></div></main>`;
  try{
    if(!reference) throw new Error("Paystack did not return a payment reference. If you paid, contact the school before trying again.");
    await apiRequest("/api/paystack/verify",{method:"POST",body:JSON.stringify({reference})});
    store.set("sean_registration_key","");
    store.set("sean_registration_email","");
    store.set("sean_registration_subjects",[]);
    state.registrationIdempotencyKey="";
    state.registrationEmail="";
    state.registrationSubjects=[];
    state.paymentReference="";
    state.pendingStudent=null;
    state.pendingPassword="";
    app.innerHTML=`<main class="auth-panel"><div class="auth-card"><div class="character-icon">${characterIllustration("success")}</div><h2>Payment verified</h2><p>Your enrollment is active. Sign in with the email and password you registered to open your student dashboard.</p><button class="btn btn-primary" data-action="login">Sign in to your account</button></div></main>`;
  }catch(error){
    app.innerHTML=`<main class="auth-panel"><div class="auth-card"><div class="character-icon">${characterIllustration("review")}</div><h2>Payment not verified yet</h2><p>${escapeHTML(error.message)}</p>${reference?`<p>Paystack reference: <strong>${escapeHTML(reference)}</strong></p><button class="btn btn-outline" data-action="verify-payment">Retry verification</button>`:""}<p>If your bank confirms a charge, do not pay again. Contact the school with your Paystack reference.</p><button class="btn btn-outline" data-action="login">Sign in / check enrollment</button></div></main>`;
  }
}

function appShell(role, page, content){
  const nav = role==="Teacher"
    ? [{id:"overview",label:"Overview",icon:"home"},{id:"classes",label:"Classes",icon:"class"},{id:"attendance",label:"Attendance",icon:"tasks"},{id:"lessons",label:"Lessons",icon:"content"},{id:"assignments",label:"Assignments",icon:"tasks"},{id:"questions",label:"Student Q&A",icon:"chat"},{id:"grading",label:"Grading",icon:"chart"},{id:"wallet",label:"Wallet",icon:"chart"}]
    : role==="Operations"
      ? [{id:"teachers",label:"Teacher approvals",icon:"home"},{id:"assignments",label:"Teacher assignments",icon:"class"},{id:"wallets",label:"Teacher wallets",icon:"chart"}]
      : [{id:"dashboard",label:"Home",icon:"home"},{id:"curriculum",label:"My Lessons",icon:"book"},{id:"assignments",label:"Assignments",icon:"tasks"},{id:"grades",label:"Grades",icon:"chart"},{id:"messages",label:"Ask a Teacher",icon:"chat"},{id:"profile",label:"My Profile",icon:"settings"}];
  const pageTitle=role==="Teacher"?(page==="wallet"?"Teacher Wallet":"Teacher Portal"):role==="Operations"?(page==="wallets"?"Teacher Wallets":"School Operations"):"Student Dashboard";
  const notifications=(role==="Teacher"?state.teacherData?.notifications:state.studentData?.notifications)||[];
  const unreadNotifications=notifications.filter(item=>!item.read_at).length;
  app.innerHTML=`<div class="app-layout">
    <aside class="sidebar" id="sidebar"><a class="brand" href="#" data-app-page="${role==="Teacher"?"overview":role==="Operations"?"teachers":"dashboard"}"><span class="brand-mark"><img class="school-logo" src="/assets/sean-school-logo.svg" alt="" /></span><span>Sean School</span></a><nav class="side-nav">${nav.map(n=>`<button class="side-link ${page===n.id?"active":""}" data-app-page="${n.id}"><span>${icon(n.icon)}</span>${n.label}</button>`).join("")}</nav><div class="sidebar-foot"><button class="side-link" data-action="logout"><span>${icon("logout")}</span>Sign out</button></div></aside>
    <div class="sidebar-backdrop" data-action="sidebar-close"></div>
    <main class="main"><header class="app-header"><div style="display:flex;align-items:center;gap:10px"><button class="mobile-menu" data-action="sidebar" aria-label="Open sidebar" aria-expanded="false"><span class="burger-icon"><i></i><i></i><i></i></span></button><h2>${pageTitle}</h2></div><div class="header-actions">${role==="Teacher"?`<button class="btn btn-outline" data-notifications>Notifications${unreadNotifications?` · ${unreadNotifications}`:""}</button><div class="mode-switch"><button class="mode-btn ${state.mode==="OFFLINE"?"active":""}" data-mode="OFFLINE">Offline</button><button class="mode-btn ${state.mode==="ONLINE"?"active":""}" data-mode="ONLINE">Online</button></div>`:role==="Operations"?`<span>${escapeHTML(state.user?.name||"Operations")}</span>`:`<button class="btn btn-outline" data-notifications>Notifications${unreadNotifications?` · ${unreadNotifications}`:""}</button><button class="avatar profile-avatar" type="button" data-app-page="profile" title="Open my profile">${escapeHTML((state.user?.name||"U").charAt(0))}</button>`}</div></header><div class="content">${content}</div></main>
  </div>`;
  bindYouTubeThumbnails(app);
  document.querySelectorAll("[data-app-page]").forEach(el=>el.onclick=e=>{
    e.preventDefault();
    const p=el.dataset.appPage;
    $("#sidebar")?.classList.remove("open");
    $(".mobile-menu")?.classList.remove("active");
    $(".mobile-menu")?.setAttribute("aria-expanded","false");
    document.querySelector(".sidebar-backdrop")?.classList.remove("open");
    if(role==="Teacher"){if(p==="wallet")refreshTeacher("wallet").catch(error=>toast(error.message));else teacher(p);}
    else if(role==="Operations")operations(p);
    else student(p);
  });
  document.querySelectorAll("[data-mode]").forEach(el=>el.onclick=()=>{
    state.mode=el.dataset.mode;
    store.set("sean_teacher_mode",state.mode);
    if(state.mode==="ONLINE"&&!navigator.onLine) toast("Online mode selected, but there is no connection. Online tools are unavailable.");
    else toast(state.mode==="ONLINE"?"Online mode activated.":"Offline mode activated. Local classroom tools are ready.");
    teacher("overview");
    if(state.mode==="ONLINE"&&navigator.onLine&&syncQueueCount())syncOfflineRecords();
  });
  document.querySelector("[data-notifications]")?.addEventListener("click",()=>showNotifications(role));
}

function showNotifications(role){
  const rows=(role==="Teacher"?state.teacherData?.notifications:state.studentData?.notifications)||[];
  const body=rows.length?rows.map(item=>`<article class="lesson-row"><div class="lesson-info"><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.message||"")} · ${escapeHTML(formatDate(item.created_at))}</small></div>${item.read_at?"<span>Read</span>":`<button class="btn btn-soft" data-read-notification="${item.id}">Mark read</button>`}</article>`).join(""):`<p>No notifications yet.</p>`;
  const panel=modal("Notifications",body);
  panel.querySelectorAll("[data-read-notification]").forEach(button=>button.onclick=async()=>{
    const action={action:"read-notification",notificationId:button.dataset.readNotification};
    try{
      await apiRequest(role==="Teacher"?"/api/teacher/actions":"/api/student/actions",{method:"POST",body:JSON.stringify(action)});
      if(role==="Teacher")await loadTeacherData();else await loadStudentData();
      panel.remove();
      showNotifications(role);
      if(role==="Teacher")teacher(state.teacherPage||"overview");
    }catch(error){toast(error.message)}
  });
}

function operations(page="teachers"){
  const data=state.operationsData||{teachers:[],assignments:[]};
  let content="";
  if(page==="teachers"){
    const pending=data.teachers.filter(item=>item.account_status==="pending");
    const approved=data.teachers.filter(item=>item.account_status==="approved");
    const applications=data.applications||[];
    const applicationRows=applications.map(item=>{
      const pay=Number(item.monthly_salary_expectation||0);
      const expected=item.pay_frequency==="weekly"?Math.round(pay*12/52/100)*100:pay;
      const cadence=item.pay_frequency==="weekly"?" / week":" / month";
      const detail=`<details class="tutor-application-details"><summary>View application</summary><div><p><strong>Qualifications</strong><br>${escapeHTML(item.qualifications)}</p><p><strong>Teaching approach</strong><br>${escapeHTML(item.teaching_approach)}</p><p><strong>Availability</strong><br>${escapeHTML(item.availability)}</p><p><strong>Age groups</strong><br>${(item.age_groups||[]).map(escapeHTML).join(", ")}</p><p><strong>Teaching formats</strong><br>${(item.teaching_formats||[]).map(escapeHTML).join(", ")}</p>${item.portfolio_url?`<p><strong>Portfolio</strong><br><a href="${escapeHTML(item.portfolio_url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(item.portfolio_url)}</a></p>`:""}</div></details>`;
      return `<tr><td><strong>${escapeHTML(item.full_name)}</strong><br><small>${escapeHTML(item.email)} · ${escapeHTML(item.phone)}</small><br><small>${escapeHTML(item.location)}</small></td><td>${(item.subjects||[]).map(escapeHTML).join(", ")}</td><td>${Number(item.experience_years)} yrs</td><td><strong>₦${expected.toLocaleString("en-NG")}${cadence}</strong></td><td><span class="status pending">${escapeHTML(item.status)}</span><br><small>${escapeHTML(formatDate(item.created_at))}</small></td><td>${detail}</td></tr>`;
    }).join("");
    const rows=data.teachers.map(item=>{
      const subjects=(item.teacher_subjects||[]).map(row=>escapeHTML(row.subject?.subject_name||"")).join(", ");
      const action=item.account_status==="pending"
        ?`<button class="btn btn-primary" data-approve-teacher="${item.id}">Approve</button>`
        :item.account_status==="approved"
          ?`<button class="btn btn-outline" data-suspend-teacher="${item.id}">Suspend</button>`
          :"—";
      return `<tr><td><strong>${escapeHTML(item.full_name)}</strong><br><small>${escapeHTML(item.bio||"")}</small></td><td>${subjects}</td><td>${Number(item.maximum_student_capacity)}</td><td><span class="status ${item.account_status}">${escapeHTML(item.account_status)}</span></td><td>${escapeHTML(formatDate(item.created_at))}</td><td>${action}</td></tr>`;
    }).join("");
    content=`<div class="welcome"><div><small class="panel-kicker">SCHOOL OPERATIONS</small><h1>Teacher approvals</h1><p>Review new tutor applications, subject qualifications and teacher access.</p></div></div><div class="stat-grid"><div class="stat-card"><div class="stat-label">New applications</div><div class="stat-value">${applications.filter(item=>item.status==="pending").length}</div></div><div class="stat-card"><div class="stat-label">Approved teachers</div><div class="stat-value">${approved.length}</div></div><div class="stat-card"><div class="stat-label">Pending student assignments</div><div class="stat-value">${data.assignments.filter(item=>item.assignment_status==="pending_assignment").length}</div></div></div><div class="panel table-wrap tutor-applications-admin"><div class="panel-head"><h3>New tutor applications</h3><span class="chip">${applications.length} received</span></div><table class="table"><thead><tr><th>Applicant</th><th>Subjects</th><th>Experience</th><th>Pay expectation</th><th>Status</th><th>Details</th></tr></thead><tbody>${applicationRows||`<tr><td colspan="6">No tutor applications received yet.</td></tr>`}</tbody></table></div><div class="panel table-wrap"><div class="panel-head"><h3>Teacher accounts</h3></div><table class="table"><thead><tr><th>Teacher</th><th>Subjects</th><th>Capacity</th><th>Status</th><th>Registered</th><th>Action</th></tr></thead><tbody>${rows||`<tr><td colspan="6">No teacher registrations yet.</td></tr>`}</tbody></table></div>`;
  }else if(page==="wallets"){
    const ledger=data.walletTransactions||[];
    const walletFor=id=>{const summary=(data.wallets||[]).find(row=>row.teacher_id===id)||{};const entries=ledger.filter(row=>row.teacher_id===id);return{earned:Number(summary.total_earned_kobo||0),balance:Number(summary.balance_kobo||0),count:entries.length};};
    const rows=data.teachers.filter(item=>item.account_status==="approved").map(item=>{const wallet=walletFor(item.id);return `<tr><td><strong>${escapeHTML(item.full_name)}</strong><br><small>${escapeHTML(item.email||"")}</small></td><td><strong>${formatNairaKobo(wallet.earned)}</strong></td><td><strong>${formatNairaKobo(wallet.balance)}</strong></td><td>${wallet.count}</td><td><button class="btn btn-primary" data-demo-wallet="${item.id}" data-demo-wallet-name="${escapeHTML(item.full_name)}">Add demo payout</button></td></tr>`;}).join("");
    const history=ledger.slice(0,40).map(item=>`<tr><td>${escapeHTML(item.teacher?.full_name||"Teacher")}</td><td>${escapeHTML(item.description||"Demo payout")}</td><td><strong>${formatNairaKobo(item.amount_kobo)}</strong></td><td><small>${escapeHTML(formatDate(item.created_at))}</small></td><td><small>${escapeHTML(item.reference)}</small></td></tr>`).join("");
    const earnedAll=(data.wallets||[]).reduce((sum,row)=>sum+Number(row.total_earned_kobo||0),0);
    content=`<div class="welcome"><div><small class="panel-kicker">SCHOOL FINANCE · DEMO</small><h1>Teacher wallets</h1><p>Review balances and add demo payouts. These entries do not move real money.</p></div></div><div class="stat-grid"><div class="stat-card"><div class="stat-label">Total demo payouts</div><div class="stat-value">${formatNairaKobo(earnedAll)}</div><div class="stat-foot">Across all teacher wallets</div></div><div class="stat-card"><div class="stat-label">Teachers with wallets</div><div class="stat-value">${data.teachers.filter(item=>item.account_status==="approved").length}</div><div class="stat-foot">Approved teacher accounts</div></div><div class="stat-card"><div class="stat-label">Ledger entries</div><div class="stat-value">${ledger.length}</div><div class="stat-foot">Most recent 300 records loaded</div></div></div><section class="panel table-wrap wallet-admin-table"><div class="panel-head"><h3>Teacher balances</h3><span class="chip">Demo mode</span></div><table class="table"><thead><tr><th>Teacher</th><th>Total earned</th><th>Available balance</th><th>Entries</th><th>Action</th></tr></thead><tbody>${rows||`<tr><td colspan="5">No approved teachers are available for demo payouts.</td></tr>`}</tbody></table></section><section class="panel table-wrap wallet-history"><div class="panel-head"><h3>Recent wallet activity</h3></div><table class="table"><thead><tr><th>Teacher</th><th>Description</th><th>Amount</th><th>Date</th><th>Reference</th></tr></thead><tbody>${history||`<tr><td colspan="5">No wallet activity yet.</td></tr>`}</tbody></table></section>`;
  }else{
    const rows=data.assignments.map(item=>{
      const qualified=data.teachers.filter(teacher=>teacher.account_status==="approved"
        &&teacher.availability_status==="available"
        &&(teacher.teacher_subjects||[]).some(row=>row.subject?.id===item.subject_id&&row.availability==="available"));
      return `<tr><td>${escapeHTML(item.student?.full_name||"Student")} · ${escapeHTML(item.student?.age_tier||"")}</td><td>${escapeHTML(item.subject?.subject_name||"")}</td><td><span class="status ${item.assignment_status}">${escapeHTML(item.assignment_status.replace("_"," "))}</span><br><small>${escapeHTML(item.assignment_reason||"")}</small></td><td>${escapeHTML(item.teacher?.full_name||"Unassigned")}</td><td>${item.assignment_status==="pending_assignment"||item.assignment_status==="assigned"||item.assignment_status==="reassigned"?`<select id="reassign-${item.id}" aria-label="Qualified teacher for ${escapeHTML(item.student?.full_name||"student")}">${qualified.map(teacher=>`<option value="${teacher.id}">${escapeHTML(teacher.full_name)}</option>`).join("")}</select><button class="btn btn-soft" data-reassign="${item.id}" ${qualified.length?"":"disabled"}>Assign</button>`:"—"}</td></tr>`;
    }).join("");
    content=`<div class="welcome"><div><small class="panel-kicker">SCHOOL OPERATIONS</small><h1>Teacher assignments</h1><p>Pending assignments retry automatically when approved teacher capacity becomes available.</p></div></div><div class="panel table-wrap"><table class="table"><thead><tr><th>Student</th><th>Subject</th><th>Status</th><th>Current teacher</th><th>Manual reassignment</th></tr></thead><tbody>${rows||`<tr><td colspan="5">No assignment records yet.</td></tr>`}</tbody></table></div>`;
  }
  appShell("Operations",page,content);
  document.querySelectorAll("[data-approve-teacher]").forEach(button=>button.onclick=()=>operationsAction("approve-teacher",{teacherId:button.dataset.approveTeacher},page));
  document.querySelectorAll("[data-suspend-teacher]").forEach(button=>button.onclick=()=>operationsAction("suspend-teacher",{teacherId:button.dataset.suspendTeacher},page));
  document.querySelectorAll("[data-demo-wallet]").forEach(button=>button.onclick=()=>demoWalletModal(button.dataset.demoWallet,button.dataset.demoWalletName));
  document.querySelectorAll("[data-reassign]").forEach(button=>button.onclick=()=>{
    const select=$(`#reassign-${button.dataset.reassign}`);
    if(!select?.value){toast("No available qualified teacher matches this subject.");return}
    operationsAction("reassign-teacher",{
      assignmentId:button.dataset.reassign,
      teacherId:select.value,
      reason:"Manual reassignment by school operations"
    },page);
  });
}

function demoWalletModal(teacherId,teacherName){
  const panel=modal("Add demo payout",`<form id="demoWalletForm"><p class="wallet-modal-copy">Add a demo credit to <strong>${escapeHTML(teacherName)}</strong>. This only updates the school's internal demo ledger; no bank or payment provider is contacted.</p><div class="field"><label for="demoWalletAmount">Amount (₦)</label><input id="demoWalletAmount" name="amount" type="number" min="1" max="1000000" step="1" required placeholder="e.g. 25000"></div><div class="field"><label for="demoWalletDescription">Payout note</label><input id="demoWalletDescription" name="description" maxlength="240" placeholder="e.g. December teaching allowance"></div><button class="btn btn-primary" type="submit" style="width:100%">Confirm demo payout</button></form>`);
  panel.querySelector("#demoWalletForm").addEventListener("submit",async event=>{event.preventDefault();const form=new FormData(event.currentTarget);const submit=event.currentTarget.querySelector('button[type="submit"]');submit.disabled=true;submit.textContent="Adding payout…";try{await apiRequest("/api/operations/wallet",{method:"POST",body:JSON.stringify({teacherId,amountNaira:Number(form.get("amount")),description:form.get("description")})});panel.remove();state.operationsData=await apiRequest("/api/operations/data");operations("wallets");toast("Demo payout added to the teacher wallet.");}catch(error){submit.disabled=false;submit.textContent="Confirm demo payout";toast(error.message);}});
}

async function operationsAction(action,payload,page){
  try{
    await apiRequest("/api/operations/actions",{method:"POST",body:JSON.stringify({action,...payload})});
    state.operationsData=await apiRequest("/api/operations/data");
    toast(action==="approve-teacher"?"Teacher approved; pending student assignments were retried.":action==="suspend-teacher"?"Teacher suspended; active assignments were rebalanced where capacity allowed.":"Teacher assignment updated.");
    operations(page);
  }catch(error){toast(error.message)}
}

function student(page="dashboard"){
  const u=state.user;
  if(!u||u.role!=="Student"){
    landing();
    return;
  }
  const data=state.studentData||{};
  const studentAssignments=assignmentRecords();
  const completedLessons=new Set((data.lessonProgress||[]).filter(row=>row.status==="completed").map(row=>row.lesson_id));
  const grades=data.grades||[];
  const averageGrade=grades.length
    ?Math.round(grades.reduce((sum,row)=>sum+Number(row.score||0)/Math.max(Number(row.maximum_score||1),1)*100,0)/grades.length)
    :null;
  const firstName=escapeHTML((u.name||"Student").split(" ")[0]);
  state.tier=u.tier||"Junior";
  let content="";
  if(page==="dashboard"){
    const upcoming=(data.classes||[]).filter(item=>new Date(item.schedule_at)>=new Date()).sort((a,b)=>new Date(a.schedule_at)-new Date(b.schedule_at)).slice(0,3);
    const activeAssignments=studentAssignments.filter(item=>item.status!=="Graded").slice(0,3);
    const progressRows=(data.subjects||[]).map(enrollment=>{
      const name=enrollment.subject?.subject_name||"Subject";
      const subjectLessons=(data.lessons||[]).filter(item=>item.subject?.subject_name===name);
      const completed=subjectLessons.filter(item=>completedLessons.has(item.id)).length;
      const progress=subjectLessons.length?Math.round(completed/subjectLessons.length*100):0;
      return `<article class="subject-progress-item">
        <div class="subject-progress-top"><strong>${escapeHTML(name)}</strong><span class="subject-progress-value">${subjectLessons.length?`${progress}%`:"Not started"}</span></div>
        <div class="subject-progress-meta">${subjectLessons.length?`${completed} of ${subjectLessons.length} lessons completed`:"Lessons will appear when your teacher publishes them"}</div>
        <div class="subject-progress-track" role="progressbar" aria-label="${escapeHTML(name)} progress" aria-valuenow="${progress}" aria-valuemin="0" aria-valuemax="100"><span style="width:${progress}%"></span></div>
      </article>`;
    }).join("");
    const classMarkup=upcoming.map(item=>{
      const when=new Date(item.schedule_at);
      return `<article class="upcoming-class"><div class="date-block"><strong>${when.toLocaleDateString("en-NG",{day:"2-digit"})}</strong><span>${escapeHTML(when.toLocaleDateString("en-NG",{month:"short"}).toUpperCase())}</span></div><div class="class-detail"><span class="class-subject">${escapeHTML(item.subject?.subject_name||"CLASS")} · ${escapeHTML(item.delivery_format||"").toUpperCase()}</span><h4>${escapeHTML(item.title)}</h4><p>${escapeHTML(formatDate(item.schedule_at))} · ${escapeHTML(item.teacher?.full_name||"Teacher")}</p></div><span class="class-state">Scheduled</span></article>`;
    }).join("")||`<div class="empty-assignments"><strong>No upcoming classes yet.</strong><p>Your assigned teacher's published classes will appear here.</p></div>`;
    const assignmentMarkup=activeAssignments.map(item=>`<article class="assignment-card"><div class="assignment-mark">${characterIllustration(item.subject?.subject_name==="Mathematics"?"mathematics":"reading")}</div><div class="assignment-detail"><span class="class-subject">${escapeHTML(item.subject?.subject_name||"")}</span><h4>${escapeHTML(item.title)}</h4><p>${escapeHTML(item.instructions||"Review the assignment instructions.")}</p><div class="assignment-meta"><span class="due-label">Due ${escapeHTML(formatDate(item.due_at))}</span><span class="status ${item.status.toLowerCase()}">${item.status}</span></div></div><button class="assignment-open" data-open-assignment="${item.id}" aria-label="Open ${escapeHTML(item.title)}">→</button></article>`).join("")||`<div class="empty-assignments"><strong>All caught up.</strong><p>No pending assignments right now.</p></div>`;
    const continueLessons=(data.lessons||[]).filter(item=>!completedLessons.has(item.id)).slice(0,3);
    const assignmentStatus=(data.teacherAssignments||[]).map(item=>{
      const assigned=Boolean(item.teacher?.full_name);
      return `<div class="teacher-match-row">
        <div class="teacher-match-copy"><strong>${escapeHTML(item.subject?.subject_name||"Subject")}</strong><span>${assigned?escapeHTML(item.teacher.full_name):"We’re finding your teacher"}</span></div>
        <span class="teacher-match-status ${assigned?"is-assigned":"is-pending"}">${assigned?"Assigned":"Pending"}</span>
      </div>`;
    }).join("");
    content=`<div class="welcome"><div><small style="color:var(--muted)">${escapeHTML(new Date().toLocaleDateString("en-NG",{weekday:"long",day:"numeric",month:"long"}).toUpperCase())}</small><h1>Welcome back, ${firstName}.</h1><p>Your learning and class updates, all in one place.</p></div><button class="btn btn-primary" data-student-page="curriculum">Continue learning</button></div>
      <div class="stat-grid"><div class="stat-card"><div class="stat-label">Learning tier</div><div class="stat-value">${escapeHTML(u.tier||"")}</div><div class="stat-foot">Personal learning programme</div></div><div class="stat-card"><div class="stat-label">Lessons completed</div><div class="stat-value">${completedLessons.size}</div><div class="stat-foot">Across your published lessons</div></div><div class="stat-card"><div class="stat-label">Average score</div><div class="stat-value">${averageGrade===null?"—":`${averageGrade}%`}</div><div class="stat-foot">${grades.length?"From published grades":"No grades published yet"}</div></div><div class="stat-card"><div class="stat-label">Open assignments</div><div class="stat-value">${studentAssignments.filter(item=>item.status!=="Graded").length}</div><div class="stat-foot">Including submitted work awaiting review</div></div></div>
      <div class="dashboard-grid"><section class="panel"><div class="panel-head"><h3>Continue learning</h3><button class="text-button" data-student-page="curriculum">View all</button></div>${continueLessons.length?continueLessons.map(lessonRow).join(""):`<div class="empty-assignments"><strong>No lessons available yet.</strong><p>Lessons appear here when an assigned teacher publishes them.</p></div>`}</section><aside class="panel progress-panel">
        <div class="progress-panel-section">
          <div class="panel-head"><div><h3>Subject progress</h3><p class="progress-panel-caption">Your learning at a glance</p></div></div>
          <div class="subject-progress-list">${progressRows||`<p class="progress-panel-empty">No subjects are active on this profile.</p>`}</div>
        </div>
        <div class="teacher-match-section">
          <div class="panel-head"><h3>My teachers</h3></div>
          <div class="teacher-match-list">${assignmentStatus||`<p class="progress-panel-empty">Teacher assignment updates will appear here.</p>`}</div>
        </div>
      </aside></div>
      <div class="dashboard-grid student-work-grid"><section class="panel upcoming-panel"><div class="panel-head"><div><small class="panel-kicker">YOUR SCHEDULE</small><h3>Upcoming classes</h3></div></div>${classMarkup}</section><section class="panel assignments-panel"><div class="panel-head"><div><small class="panel-kicker">KEEP MOVING FORWARD</small><h3>Assignments</h3></div><button class="text-button" data-student-page="assignments">See all</button></div>${assignmentMarkup}</section></div>`;
  } else if(page==="curriculum"){
    const filtered=data.lessons||[];
    content=`<div class="welcome"><div><small style="color:var(--muted)">CURRICULUM</small><h1>My lessons</h1><p>${escapeHTML(u.tier)} learning experience</p></div><span class="chip">${escapeHTML(u.tier)} tier</span></div><div class="lesson-grid">${filtered.length?filtered.map(lessonCard).join(""):`<div class="panel">No published lessons are available yet. Check back when your teacher adds lessons to your classes.</div>`}</div>`;
  } else if(page==="assignments"){
    content=`<div class="welcome"><div><small style="color:var(--muted)">WORKSPACE</small><h1>Assignments</h1><p>Review tasks and submit your answers.</p></div></div><div class="panel table-wrap"><table class="table"><thead><tr><th>Assignment</th><th>Subject</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>${studentAssignments.map(item=>`<tr><td><strong>${escapeHTML(item.title)}</strong><br><small>${escapeHTML(item.instructions||"")}</small></td><td>${escapeHTML(item.subject?.subject_name||"")}</td><td>${escapeHTML(formatDate(item.due_at))}</td><td><span class="status ${item.status.toLowerCase()}">${item.status}</span></td><td>${item.status==="Graded"?`<span>${Number(item.grade.score)} / ${Number(item.grade.maximum_score)}</span>`:`<button class="btn btn-soft" data-submit="${item.id}">${item.status==="Submitted"?"Update submission":"Submit"}</button>`}</td></tr>`).join("")||`<tr><td colspan="5">No published assignments yet.</td></tr>`}</tbody></table></div>`;
  } else if(page==="grades"){
    const gradeRows=grades.map(grade=>{
      const submission=(data.submissions||[]).find(row=>row.id===grade.submission_id);
      const item=(data.assignments||[]).find(row=>row.id===submission?.assignment_id);
      return `<tr><td>${escapeHTML(item?.title||"Assignment")}</td><td>${escapeHTML(item?.subject?.subject_name||"")}</td><td><strong>${Number(grade.score)} / ${Number(grade.maximum_score)}</strong></td><td>${escapeHTML(grade.feedback||"")}</td></tr>`;
    }).join("");
    content=`<div class="welcome"><div><small style="color:var(--muted)">ACADEMICS</small><h1>Grades & progress</h1><p>Your latest teacher feedback.</p></div></div><div class="stat-grid"><div class="stat-card"><div class="stat-label">Overall average</div><div class="stat-value">${averageGrade===null?"—":`${averageGrade}%`}</div></div><div class="stat-card"><div class="stat-label">Completed lessons</div><div class="stat-value">${completedLessons.size}</div></div><div class="stat-card"><div class="stat-label">Subjects</div><div class="stat-value">${(data.subjects||[]).length}</div></div><div class="stat-card"><div class="stat-label">Graded items</div><div class="stat-value">${grades.length}</div></div></div><div class="panel" style="margin-top:18px"><div class="panel-head"><h3>Graded items</h3></div><div class="table-wrap"><table class="table"><thead><tr><th>Item</th><th>Subject</th><th>Score</th><th>Feedback</th></tr></thead><tbody>${gradeRows||`<tr><td colspan="4">No grades have been published yet.</td></tr>`}</tbody></table></div></div>`;
  } else if(page==="messages"){
    const questionRows=(data.questions||[]).map(item=>`<article class="lesson-row"><div class="lesson-thumb">${characterIllustration("teacher")}</div><div class="lesson-info"><strong>${escapeHTML(item.subject?.subject_name||"Question")} · ${escapeHTML(item.topic||"")}</strong><small>${escapeHTML(item.question)}</small>${(item.teacher_replies||[]).map(reply=>`<p><strong>${escapeHTML(item.teacher?.full_name||"Teacher")}:</strong> ${escapeHTML(reply.reply)}</p>`).join("")}</div><span class="status ${item.status}">${escapeHTML(item.status)}</span></article>`).join("");
    const subjectOptions=(data.teacherAssignments||[]).filter(item=>item.teacher?.id).map(item=>`<option value="${item.subject_id}">${escapeHTML(item.subject?.subject_name||"Subject")} · ${escapeHTML(item.teacher.full_name)}</option>`).join("");
    content=`<div class="welcome"><div><small style="color:var(--muted)">SUPPORT</small><h1>Ask a teacher</h1><p>Send a question to your assigned subject teacher and follow the conversation.</p></div></div><div class="dashboard-grid"><section class="panel"><div class="panel-head"><h3>My questions</h3></div>${questionRows||`<p>You have not asked a question yet.</p>`}</section><aside class="panel"><div class="panel-head"><h3>New question</h3></div><div class="field"><label for="questionSubject">Assigned subject</label><select id="questionSubject">${subjectOptions}</select></div><div class="field"><label for="questionLesson">Related lesson (optional)</label><select id="questionLesson"><option value="">General question</option>${(data.lessons||[]).map(item=>`<option value="${item.id}">${escapeHTML(item.title)}</option>`).join("")}</select></div><div class="field"><label for="questionText">Your question</label><textarea id="questionText" maxlength="4000" placeholder="Describe what you would like help with"></textarea></div><button class="btn btn-primary" id="sendQuestion" ${subjectOptions?"":"disabled"}>Send question</button></aside></div>`;
  } else if(page==="profile"){
    content=`<div class="welcome"><div><small style="color:var(--muted)">STUDENT ACCOUNT</small><h1>My profile</h1><p>Your personal learning information.</p></div></div>
      <div class="profile-layout"><aside class="profile-summary panel"><div class="profile-avatar-large">${escapeHTML((u.name||"Student").split(" ").map(x=>x[0]).slice(0,2).join("").toUpperCase())}</div><h2>${escapeHTML(u.name||"Student")}</h2><span class="chip">${escapeHTML(u.tier||"Junior")} learner</span><p>${escapeHTML(u.email||"")}</p></aside>
      <section class="panel profile-form-panel"><div class="panel-head"><h3>Profile details</h3><span class="status graded">Saved</span></div><form id="profileForm"><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><div class="field"><label>Full name</label><input name="name" required maxlength="120" value="${escapeHTML(u.name||"")}"></div><div class="field"><label>Age</label><input name="age" type="number" min="5" max="16" required value="${escapeHTML(u.age||"")}"></div></div><div class="field"><label>School</label><input name="school" maxlength="160" value="${escapeHTML(u.school||"")}" placeholder="School name"></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><div class="field"><label>Parent or guardian</label><input name="guardian" maxlength="120" value="${escapeHTML(u.guardian||"")}"></div><div class="field"><label>Guardian contact</label><input name="guardianContact" maxlength="160" value="${escapeHTML(u.guardianContact||"")}"></div></div><div class="field"><label>About me</label><textarea name="bio" maxlength="1000" placeholder="Share what you enjoy learning">${escapeHTML(u.bio||"")}</textarea></div><div class="field"><label>Learning interests</label><input name="interests" maxlength="300" value="${escapeHTML(u.interests||"")}" placeholder="Science, stories, puzzles..."></div><button class="btn btn-primary" type="submit">Save Profile</button></form></section></div>`;
  }
  appShell("Student",page,content);
  bindStudent(page,u);
}

function youtubeVideoId(value){
  if(typeof value!=="string")return "";
  let url;
  try{url=new URL(value)}catch{return ""}
  const host=url.hostname.toLowerCase();
  if(!["youtube.com","www.youtube.com","m.youtube.com","youtu.be","youtube-nocookie.com","www.youtube-nocookie.com"].includes(host)
      ||!["https:","http:"].includes(url.protocol)||url.username||url.password||url.port)return "";
  let id="";
  if(host==="youtu.be")id=url.pathname.match(/^\/([A-Za-z0-9_-]{11})\/?$/)?.[1]||"";
  else if(url.pathname==="/watch")id=url.searchParams.get("v")||"";
  else id=url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})\/?$/)?.[1]||"";
  return /^[A-Za-z0-9_-]{11}$/.test(id)?id:"";
}

function youtubeWatchUrl(value){
  const id=youtubeVideoId(value);
  return id?`https://www.youtube.com/watch?v=${id}`:"";
}

function youtubePlayerMarkup(value,title){
  const id=youtubeVideoId(value);
  if(!id)return `<div class="video-placeholder"><div><strong>No YouTube video attached</strong><br><small>Your teacher may add a YouTube link later.</small></div></div>`;
  const watchUrl=`https://www.youtube.com/watch?v=${id}`;
  return `<div class="youtube-player"><iframe src="https://www.youtube-nocookie.com/embed/${id}" title="${escapeHTML(`YouTube lesson: ${title}`)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div><div class="youtube-link-row"><a class="youtube-link" href="${watchUrl}" target="_blank" rel="noopener noreferrer">Watch on YouTube</a></div>`;
}

function youtubeThumbnailMarkup(value,title,kind){
  const fallback=`<div class="thumbnail-fallback">${characterIllustration(kind)}</div>`;
  const id=youtubeVideoId(value);
  if(!id)return fallback;
  return `${fallback}<img class="youtube-thumbnail" data-youtube-thumbnail src="https://img.youtube.com/vi/${id}/hqdefault.jpg" alt="${escapeHTML(title)} video thumbnail" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
}

function bindYouTubeThumbnails(root){
  root.querySelectorAll("[data-youtube-thumbnail]").forEach(image=>{
    const showFallback=()=>image.classList.add("thumbnail-error");
    image.addEventListener("error",showFallback,{once:true});
    if(image.complete&&!image.naturalWidth)showFallback();
  });
}

function lessonRow(lesson){
  const kind=lesson.subject?.subject_name==="Mathematics"?"mathematics":"reading";
  const videoLabel=youtubeVideoId(lesson.video_url)?`<small class="lesson-video-label">YouTube video</small>`:"";
  return `<div class="lesson-row"><div class="lesson-thumb">${youtubeThumbnailMarkup(lesson.video_url,lesson.title,kind)}</div><div class="lesson-info"><strong>${escapeHTML(lesson.title)}</strong><small>${escapeHTML(lesson.subject?.subject_name||"")} · ${escapeHTML(lesson.topic||"")}</small>${videoLabel}</div><button class="btn btn-soft" data-open-lesson="${lesson.id}">Open lesson</button></div>`;
}

function lessonCard(lesson){
  const completed=(state.studentData?.lessonProgress||[]).some(row=>row.lesson_id===lesson.id&&row.status==="completed");
  const kind=lesson.subject?.subject_name==="Mathematics"?"mathematics":"reading";
  const hasVideo=Boolean(youtubeVideoId(lesson.video_url));
  return `<article class="lesson-card"><div class="lesson-card-art">${youtubeThumbnailMarkup(lesson.video_url,lesson.title,kind)}${hasVideo?`<span class="lesson-video-badge">YouTube video</span>`:""}</div><div class="lesson-card-body"><span class="chip">${escapeHTML(lesson.topic||lesson.subject?.subject_name||"Lesson")}</span><h3>${escapeHTML(lesson.title)}</h3><p>${escapeHTML(lesson.description||lesson.subject?.subject_name||"")}</p><button class="btn btn-primary" style="width:100%" data-open-lesson="${lesson.id}">${completed?"Review lesson":"Start lesson"}</button></div></article>`;
}

function bindStudent(page,u){
  document.querySelectorAll("[data-student-page]").forEach(el=>el.onclick=()=>student(el.dataset.studentPage));
  document.querySelectorAll("[data-open-lesson]").forEach(el=>el.onclick=()=>openLesson(el.dataset.openLesson));
  document.querySelectorAll("[data-submit]").forEach(el=>el.onclick=()=>submissionModal(el.dataset.submit));
  document.querySelectorAll("[data-open-assignment]").forEach(el=>el.onclick=()=>submissionModal(el.dataset.openAssignment));
  $("#sendQuestion")?.addEventListener("click",async()=>{
    const question=$("#questionText")?.value.trim();
    const subjectId=$("#questionSubject")?.value;
    if(!question){toast("Please enter a question");return}
    if(!subjectId){toast("A teacher must be assigned before you can send a question.");return}
    const button=$("#sendQuestion");
    button.disabled=true;
    try{
      await apiRequest("/api/student/actions",{method:"POST",body:JSON.stringify({
        action:"ask-question",
        subjectId,
        lessonId:$("#questionLesson")?.value||null,
        topic:(state.studentData?.lessons||[]).find(item=>item.id===$("#questionLesson")?.value)?.topic||"",
        question
      })});
      await loadStudentData();
      toast("Question sent to your teacher.");
      student("messages");
    }catch(error){
      toast(error.message);
      button.disabled=false;
    }
  });
  $("#profileForm")?.addEventListener("submit",async e=>{
    e.preventDefault();
    const fd=new FormData(e.target);
    const age=Number(fd.get("age"));
    if(!Number.isInteger(age)||age<5||age>16){toast("Enter an age from 5 to 16");return}
    const button=e.submitter;
    button.disabled=true;
    try{
      const result=await apiRequest("/api/auth/profile",{method:"POST",body:JSON.stringify({
        name:String(fd.get("name")).trim(),
        age,
        school:String(fd.get("school")).trim(),
        guardian:String(fd.get("guardian")).trim(),
        guardianContact:String(fd.get("guardianContact")).trim(),
        bio:String(fd.get("bio")).trim(),
        interests:String(fd.get("interests")).trim()
      })});
      const data=await loadStudentData();
      state.user={...u,...result.profile,...data.profile,role:"Student"};
      toast("Profile saved");
      student("profile");
    }catch(error){
      toast(error.message);
      if(error.status===401||error.status===403){
        state.user=null;
        lessons=[];
        handleRoute();
      }
      button.disabled=false;
    }
  });
}

async function openLesson(id){
  const l=lessons.find(x=>x.id===id); if(!l)return;
  if(state.user?.role!=="Student"){
    toast("This lesson is not available for your active learning tier.");
    return;
  }
  const takeaways=Array.isArray(l.takeaways)?l.takeaways:[];
  const quiz=l.quiz||{question:"",options:[]};
  document.body.insertAdjacentHTML("beforeend",`<div class="modal-backdrop" id="lessonModal"><div class="modal"><div class="modal-head"><div><span class="chip">${escapeHTML(l.subject?.subject_name||"Lesson")}</span><h2>${escapeHTML(l.title)}</h2></div><button class="modal-close" data-close aria-label="Close lesson">×</button></div><div class="modal-body">${youtubePlayerMarkup(l.video_url,l.title)}<div style="display:flex;justify-content:space-between;margin:18px 0"><strong>Lesson takeaways</strong><small>${escapeHTML(l.topic||"")}</small></div><div class="feature-grid" style="grid-template-columns:repeat(3,1fr);gap:10px">${takeaways.map(item=>`<div class="feature-card" style="padding:14px"><strong>${escapeHTML(item)}</strong></div>`).join("")||`<p>No takeaways were added for this lesson.</p>`}</div><hr style="border:0;border-top:1px solid var(--line);margin:22px 0"><h3>Quick check</h3><p>${escapeHTML(quiz.question||"No quiz has been added.")}</p><div id="quizOptions">${quiz.options.map((option,index)=>`<button class="quiz-option" data-answer="${index}">${escapeHTML(option)}</button>`).join("")}</div><div id="quizFeedback"></div></div></div></div>`);
  document.querySelector("#lessonModal [data-close]").onclick=()=>$("#lessonModal").remove();
  document.querySelectorAll("[data-answer]").forEach(button=>button.onclick=async()=>{
    const answerIndex=Number(button.dataset.answer);
    document.querySelectorAll("[data-answer]").forEach(option=>option.disabled=true);
    try{
      const {result}=await apiRequest("/api/student/actions",{method:"POST",body:JSON.stringify({action:"lesson-attempt",lessonId:l.id,answerIndex})});
      button.classList.add(result.correct?"correct":"wrong");
      $("#quizFeedback").innerHTML=`<div class="demo-box">${result.correct?"Correct!":"Not quite yet."}${result.explanation?`<br>${escapeHTML(result.explanation)}`:""}<br><strong>${result.status==="completed"?"Lesson completion recorded.":"Review the lesson and try again."}</strong></div>`;
      await loadStudentData();
      if(!result.correct)document.querySelectorAll("[data-answer]").forEach(option=>option.disabled=false);
    }catch(error){
      toast(error.message);
      document.querySelectorAll("[data-answer]").forEach(option=>option.disabled=false);
    }
  });
}

function submissionModal(id){
  const a=assignmentRecords().find(item=>item.id===id);
  if(!a)return;
  document.body.insertAdjacentHTML("beforeend",`<div class="modal-backdrop" id="submitModal"><div class="modal"><div class="modal-head"><h2>${escapeHTML(a.title)}</h2><button class="modal-close" data-close aria-label="Close assignment">×</button></div><div class="modal-body"><span class="chip">${escapeHTML(a.subject?.subject_name||"")}</span><p>Due ${escapeHTML(formatDate(a.due_at))} · Maximum score: ${Number(a.maximum_score)}</p><p>${escapeHTML(a.instructions||"")}</p>${a.grade?`<div class="demo-box"><strong>Score: ${Number(a.grade.score)} / ${Number(a.grade.maximum_score)}</strong><br>${escapeHTML(a.grade.feedback||"")}</div>`:""}<div class="field"><label for="answerText">Written answer</label><textarea id="answerText" maxlength="10000" placeholder="Write your answer here...">${escapeHTML(a.submission?.submission_content||"")}</textarea></div><div class="field"><label for="assetLink">Supporting resource link (optional)</label><input id="assetLink" type="url" value="${escapeHTML(a.submission?.attachment_url||"")}" placeholder="https://..."></div><button class="btn btn-primary" id="confirmSubmit" ${a.status==="Graded"?"disabled":""}>${a.status==="Submitted"?"Update submission":"Submit assignment"}</button></div></div></div>`);
  $("#submitModal [data-close]").onclick=()=>$("#submitModal").remove();
  $("#confirmSubmit").onclick=async()=>{
    const content=$("#answerText").value.trim();
    if(!content){toast("A written answer is required");return}
    const button=$("#confirmSubmit");
    button.disabled=true;
    try{
      await apiRequest("/api/student/actions",{method:"POST",body:JSON.stringify({
        action:"submit-assignment",
        assignmentId:a.id,
        content,
        attachmentUrl:$("#assetLink").value.trim()
      })});
      await loadStudentData();
      $("#submitModal").remove();
      toast("Assignment submitted to your teacher.");
      student("assignments");
    }catch(error){
      toast(error.message);
      button.disabled=false;
    }
  };
}

function teacher(page="overview"){
  const data=state.teacherData||{};
  const profile=data.profile||state.user||{name:"Teacher"};
  const u={...profile,...state.user};
  const classes=data.classes||[];
  const students=data.students||[];
  const assignments=data.assignments||[];
  const lessons=data.lessons||[];
  const questions=data.questions||[];
  const submissions=data.submissions||[];
  const grades=data.grades||[];
  if(profile.accountStatus&&profile.accountStatus!=="approved"){
    const statusText=profile.accountStatus==="pending"
      ?"Your teacher registration is waiting for school approval. You can use the portal once your qualifications are reviewed."
      :"Teacher portal access is currently unavailable. Please contact the school administrator.";
    appShell("Teacher","overview",`<section class="panel approval-panel"><small class="panel-kicker">TEACHER ACCOUNT</small><h1>Approval required</h1><p>${escapeHTML(statusText)}</p><p>Account status: <strong>${escapeHTML(profile.accountStatus)}</strong></p></section>`);
    return;
  }
  let content="";
  if(page==="overview"){
    const wallet=data.wallet||{balance_kobo:0,earned_kobo:0,paid_kobo:0,transactions:[]};
    const today=new Date().toDateString();
    const todayClasses=classes.filter(item=>new Date(item.schedule_at).toDateString()===today&&item.status==="published");
    const upcoming=classes.filter(item=>item.status==="published"&&new Date(item.schedule_at)>=new Date()).sort((a,b)=>new Date(a.schedule_at)-new Date(b.schedule_at)).slice(0,4);
    const pendingSubmissions=submissions.filter(item=>item.status==="submitted");
    const upcomingMarkup=upcoming.map(item=>`<div class="lesson-row"><div class="lesson-thumb">${characterIllustration(item.subject?.subject_name==="Mathematics"?"mathematics":"reading")}</div><div class="lesson-info"><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.age_tier)} · ${escapeHTML(formatDate(item.schedule_at))}</small></div><span class="status scheduled">${escapeHTML(item.delivery_format)}</span></div>`).join("")||`<p>No upcoming published classes.</p>`;
    const availability=profile.availabilityStatus||"available";
    const subjectCapacityControls=(data.subjects||[]).map(row=>`<form class="subject-capacity-form" data-subject-capacity-form="${row.subject?.id}"><label>${escapeHTML(row.subject?.subject_name||"Subject")} capacity</label><div><input name="capacity" type="number" min="1" max="500" value="${Number(row.student_capacity)}" required><button class="btn btn-soft" type="submit">Save</button></div></form>`).join("");
    content=`<div class="welcome"><div><small style="color:var(--muted)">TEACHER WORKSPACE</small><h1>Good day, ${escapeHTML((u.name||"Teacher").split(" ")[0])}.</h1><p>${state.mode==="OFFLINE"||!navigator.onLine?"Work locally; queued records sync when the connection is available.":"Live class and student records are up to date."}</p></div><button class="btn btn-primary" id="newClassBtn">+ Add new class</button></div><section class="teacher-wallet-banner"><div><span class="wallet-eyebrow">TEACHER WALLET</span><span class="wallet-main-value">${formatNairaKobo(wallet.balance_kobo)}</span><small>Available demo balance</small></div><div class="teacher-wallet-banner-meta"><span>Total earned <strong>${formatNairaKobo(wallet.earned_kobo)}</strong></span><button class="btn btn-outline" data-app-page="wallet">View wallet</button></div></section><div class="stat-grid"><div class="stat-card"><div class="stat-label">Classes today</div><div class="stat-value">${todayClasses.length}</div></div><div class="stat-card"><div class="stat-label">Assigned students</div><div class="stat-value">${new Set(students.map(item=>item.student_id)).size}</div></div><div class="stat-card"><div class="stat-label">Submissions to grade</div><div class="stat-value">${pendingSubmissions.length}</div></div><div class="stat-card"><div class="stat-label">Pending sync</div><div class="stat-value">${syncQueueCount()}</div></div></div><div class="dashboard-grid"><section class="panel"><div class="panel-head"><h3>Upcoming classes</h3><button class="text-button" data-app-page="classes">Manage classes</button></div>${upcomingMarkup}</section><aside class="panel"><div class="panel-head"><h3>Teaching availability</h3><span class="status ${availability}">${escapeHTML(availability)}</span></div><p>Availability affects new teacher matching and capacity-based reassignment.</p><div class="attendance-actions">${["available","unavailable"].map(status=>`<button data-teacher-availability="${status}" class="${availability===status?"active":""}">${status==="available"?"Available":"Unavailable"}</button>`).join("")}</div><form id="capacityForm" class="field"><label for="maximumCapacity">Maximum student capacity</label><div><input id="maximumCapacity" name="capacity" type="number" min="1" max="500" value="${Number(profile.maximumStudentCapacity||30)}" required><button class="btn btn-soft" type="submit">Save</button></div></form>${subjectCapacityControls}<hr><div class="panel-head"><h3>Offline sync queue</h3></div><div class="subject-row"><div class="subject-label"><span>Attendance records</span><span>${store.get("sean_attendance_pending",[]).length}</span></div></div><div class="subject-row"><div class="subject-label"><span>Lesson notes</span><span>${store.get("sean_notes_pending",[]).length}</span></div></div><button class="btn btn-soft" id="syncBtn" style="width:100%" ${syncQueueCount()?"":"disabled"}>Sync queued records</button><small>${state.online?"Connected":"Offline"} · ${state.mode} mode</small></aside></div>`;
  } else if(page==="wallet"){
    const wallet=data.wallet||{balance_kobo:0,earned_kobo:0,paid_kobo:0,transactions:[]};
    const transactions=wallet.transactions||[];
    const rows=transactions.map(item=>`<tr><td><strong>${item.entry_type==="credit"?"Payout received":"Wallet adjustment"}</strong><br><small>${escapeHTML(item.description||"")}</small></td><td><span class="status ${item.entry_type==="credit"?"approved":"pending"}">${escapeHTML(item.entry_type)}</span></td><td><strong class="${item.entry_type==="credit"?"wallet-credit":"wallet-debit"}">${item.entry_type==="credit"?"+":"−"}${formatNairaKobo(item.amount_kobo)}</strong></td><td><small>${escapeHTML(formatDate(item.created_at))}</small></td><td><small>${escapeHTML(item.reference)}</small></td></tr>`).join("");
    content=`<div class="welcome"><div><small style="color:var(--muted)">PAYMENTS & EARNINGS</small><h1>My wallet</h1><p>Track your teaching earnings and demo payouts from school operations.</p></div></div><section class="teacher-wallet-banner teacher-wallet-large"><div><span class="wallet-eyebrow">AVAILABLE BALANCE</span><span class="wallet-main-value">${formatNairaKobo(wallet.balance_kobo)}</span><small>Demo funds only · no bank withdrawal is connected</small></div></section><div class="stat-grid wallet-stat-grid"><div class="stat-card"><div class="stat-label">Total earned</div><div class="stat-value">${formatNairaKobo(wallet.earned_kobo)}</div><div class="stat-foot">All credits recorded to your wallet</div></div><div class="stat-card"><div class="stat-label">Paid out</div><div class="stat-value">${formatNairaKobo(wallet.paid_kobo)}</div><div class="stat-foot">Recorded wallet debits</div></div><div class="stat-card"><div class="stat-label">Transactions</div><div class="stat-value">${transactions.length}</div><div class="stat-foot">Latest 50 wallet entries</div></div></div><section class="panel table-wrap wallet-history"><div class="panel-head"><h3>Wallet activity</h3><span class="chip">${transactions.length} records</span></div><table class="table"><thead><tr><th>Description</th><th>Type</th><th>Amount</th><th>Date</th><th>Reference</th></tr></thead><tbody>${rows||`<tr><td colspan="5">No wallet activity yet. Demo payouts from school operations will appear here.</td></tr>`}</tbody></table></section>`;
  } else if(page==="attendance"){
    const activeClasses=classes.filter(item=>item.status==="published");
    const selectedClass=activeClasses.find(item=>item.id===state.attendanceClassId)||activeClasses[0];
    state.attendanceClassId=selectedClass?.id||"";
    const participants=(data.classEnrollments||[]).filter(row=>row.class_id===selectedClass?.id);
    const savedNotes=(data.lessonNotes||[]).filter(item=>item.class_id===selectedClass?.id).slice(0,5);
    const attendanceRows=participants.map(row=>{
      const saved=(data.attendance||[]).find(item=>item.class_id===selectedClass.id&&item.student_id===row.student_id);
      const current=state.attendanceSelections[row.student_id]||saved?.attendance_status||"";
      return `<div class="attendance-row"><div class="avatar">${escapeHTML((row.student?.full_name||"S").charAt(0))}</div><span><strong>${escapeHTML(row.student?.full_name||"Student")}</strong><small>${escapeHTML(row.student?.age_tier||"")}</small></span><div class="attendance-actions">${[["present","Present"],["absent","Absent"],["late","Late"]].map(([value,label])=>`<button data-attendance="${row.student_id}" data-status="${value}" class="${current===value?"active":""}">${label}</button>`).join("")}</div></div>`;
    }).join("");
    content=`<div class="welcome"><div><small style="color:var(--muted)">CLASSROOM MANAGEMENT</small><h1>Attendance</h1><p>Record class attendance; offline entries remain queued until confirmed by the server.</p></div><select class="btn btn-outline" id="classSelect" aria-label="Choose attendance class">${activeClasses.map(item=>`<option value="${item.id}">${escapeHTML(item.title)} · ${escapeHTML(item.age_tier)}</option>`).join("")}</select></div><div class="panel">${attendanceRows||`<p>${activeClasses.length?"No students are enrolled in this class yet.":"Publish a class to take attendance."}</p>`}<button class="btn btn-primary" id="saveAttendance" style="margin-top:18px" ${participants.length?"":"disabled"}>Save attendance</button><div class="field" style="margin-top:22px"><label for="lessonNotes">Class notes</label><textarea id="lessonNotes" maxlength="10000" placeholder="Record lesson notes for this class"></textarea></div><button class="btn btn-outline" id="saveLessonNotes" ${selectedClass?"":"disabled"}>Save notes</button><p class="stat-foot">Unsynced entries: ${syncQueueCount()}</p><div class="panel-head"><h3>Recent saved notes</h3></div>${savedNotes.map(item=>`<article class="faq-item"><small>${escapeHTML(formatDate(item.created_at))}</small><p>${escapeHTML(item.notes)}</p></article>`).join("")||`<p>No synced notes for this class yet.</p>`}</div>`;
  } else if(page==="classes"){
    content=`<div class="welcome"><div><small style="color:var(--muted)">CLASSROOM MANAGEMENT</small><h1>Classes</h1><p>Create scheduled classes for your approved subjects.</p></div><div><button class="btn btn-outline" id="newAssignmentBtn">+ Add assignment</button> <button class="btn btn-primary" id="newClassBtn">+ Add class</button></div></div><div class="panel table-wrap"><table class="table"><thead><tr><th>Class</th><th>Age tier</th><th>Format</th><th>Schedule</th><th>Status</th><th></th></tr></thead><tbody>${classes.map(item=>`<tr><td><strong>${escapeHTML(item.title)}</strong><br><small>${escapeHTML(item.subject?.subject_name||"")}</small></td><td>${escapeHTML(item.age_tier)}</td><td>${escapeHTML(item.delivery_format)}</td><td>${escapeHTML(formatDate(item.schedule_at))}</td><td><span class="status ${item.status}">${escapeHTML(item.status)}</span></td><td>${item.status==="draft"?`<button class="btn btn-soft" data-publish-class="${item.id}">Publish</button>`:item.status==="published"?`<button class="btn btn-soft" data-archive-class="${item.id}">Archive</button>`:"—"}</td></tr>`).join("")||`<tr><td colspan="6">No classes have been created yet.</td></tr>`}</tbody></table></div>`;
  } else if(page==="lessons"){
    const lessonCards=lessons.map(item=>{
      const youtubeUrl=youtubeWatchUrl(item.video_url);
      const kind=item.subject?.subject_name==="Mathematics"?"mathematics":"reading";
      return `<article class="lesson-card"><div class="lesson-card-art">${youtubeThumbnailMarkup(item.video_url,item.title,kind)}${youtubeUrl?`<span class="lesson-video-badge">YouTube video</span>`:""}</div><div class="lesson-card-body"><span class="chip">${escapeHTML(item.subject?.subject_name||"")} · ${escapeHTML(item.status)}</span><h3>${escapeHTML(item.title)}</h3><p>${escapeHTML(item.topic||"")} · ${escapeHTML(item.class?.title||"")}</p>${youtubeUrl?`<a class="youtube-link" href="${youtubeUrl}" target="_blank" rel="noopener noreferrer">Open video on YouTube</a>`:""}${item.status==="draft"?`<button class="btn btn-soft" style="width:100%" data-publish-lesson="${item.id}">Publish lesson</button>`:""}</div></article>`;
    }).join("");
    content=`<div class="welcome"><div><small style="color:var(--muted)">CONTENT MANAGEMENT</small><h1>Lessons</h1><p>Create lessons linked to one of your classes.</p></div><button class="btn btn-primary" id="newLessonBtn" ${classes.length?"":"disabled"}>+ Add lesson</button></div><div class="lesson-grid">${lessonCards||`<div class="panel">No lessons created yet.</div>`}</div>`;
  } else if(page==="assignments"){
    content=`<div class="welcome"><div><small style="color:var(--muted)">ASSESSMENT</small><h1>Assignments</h1><p>Create tasks and track submitted work.</p></div><button class="btn btn-primary" id="newAssignmentBtn" ${classes.length?"":"disabled"}>+ Add assignment</button></div><div class="panel table-wrap"><table class="table"><thead><tr><th>Assignment</th><th>Class</th><th>Due</th><th>Submissions</th><th>Status</th><th></th></tr></thead><tbody>${assignments.map(item=>`<tr><td><strong>${escapeHTML(item.title)}</strong><br><small>${escapeHTML(item.subject?.subject_name||"")}</small></td><td>${escapeHTML(classes.find(row=>row.id===item.class_id)?.title||"")}</td><td>${escapeHTML(formatDate(item.due_at))}</td><td>${submissions.filter(row=>row.assignment_id===item.id).length}</td><td><span class="status ${item.status}">${escapeHTML(item.status)}</span></td><td>${item.status==="draft"?`<button class="btn btn-soft" data-publish-assignment="${item.id}">Publish</button>`:""}</td></tr>`).join("")||`<tr><td colspan="6">No assignments created yet.</td></tr>`}</tbody></table></div>`;
  } else if(page==="questions"){
    content=`<div class="welcome"><div><small style="color:var(--muted)">STUDENT SUPPORT</small><h1>Student Q&A</h1><p>Reply to questions from your assigned students.</p></div></div><div class="panel">${questions.map(item=>`<div class="lesson-row"><div class="avatar">${escapeHTML((item.student?.full_name||"S").charAt(0))}</div><div class="lesson-info"><strong>${escapeHTML(item.student?.full_name||"Student")} · ${escapeHTML(item.subject?.subject_name||"")}</strong><small>${escapeHTML(item.question)}</small></div><span class="status ${item.status}">${escapeHTML(item.status)}</span><button class="btn btn-soft" data-open-thread="${item.id}">Open</button></div>`).join("")||`<p>No student questions yet.</p>`}</div>`;
  } else if(page==="grading"){
    content=`<div class="welcome"><div><small style="color:var(--muted)">ASSESSMENT</small><h1>Assignment grading</h1><p>Review student responses and publish grades.</p></div></div><div class="panel table-wrap"><table class="table"><thead><tr><th>Student</th><th>Assignment</th><th>Submitted</th><th>Status</th><th></th></tr></thead><tbody>${submissions.map(item=>`<tr><td>${escapeHTML(item.student?.full_name||"Student")}</td><td>${escapeHTML(assignments.find(row=>row.id===item.assignment_id)?.title||"Assignment")}</td><td>${escapeHTML(formatDate(item.submitted_at))}</td><td><span class="status ${item.status}">${escapeHTML(item.status)}</span></td><td>${item.status==="submitted"?`<button class="btn btn-soft" data-grade="${item.id}">Grade</button>`:escapeHTML((grades.find(row=>row.submission_id===item.id)?.score??"Graded"))}</td></tr>`).join("")||`<tr><td colspan="5">No assignment submissions yet.</td></tr>`}</tbody></table></div>`;
  }
  appShell("Teacher",page,content);
  bindTeacher(page);
}

function syncQueueCount(){
  return store.get("sean_attendance_pending",[]).length+store.get("sean_notes_pending",[]).length;
}

async function teacherAction(action,payload){
  return apiRequest("/api/teacher/actions",{method:"POST",body:JSON.stringify({action,...payload})});
}

async function refreshTeacher(page){
  const data=await loadTeacherData();
  state.user={...state.user,...data.profile,role:"Teacher"};
  teacher(page);
}

function bindTeacher(page){
  $("#newClassBtn")?.addEventListener("click",()=>classModal());
  $("#newLessonBtn")?.addEventListener("click",()=>lessonModal());
  $("#newAssignmentBtn")?.addEventListener("click",()=>assignmentModal());
  $("#classSelect")?.addEventListener("change",event=>{
    state.attendanceClassId=event.target.value;
    state.attendanceSelections={};
    teacher("attendance");
  });
  document.querySelectorAll("[data-attendance]").forEach(b=>b.onclick=()=>{
    const studentId=b.dataset.attendance;
    state.attendanceSelections[studentId]=b.dataset.status;
    document.querySelectorAll(`[data-attendance="${studentId}"]`).forEach(x=>x.classList.remove("active"));
    b.classList.add("active");
  });
  $("#saveAttendance")?.addEventListener("click",async()=>{
    const classId=$("#classSelect")?.value;
    const participants=(state.teacherData?.classEnrollments||[]).filter(row=>row.class_id===classId);
    const records=participants.filter(row=>state.attendanceSelections[row.student_id]).map(row=>({
      classId,
      studentId:row.student_id,
      status:state.attendanceSelections[row.student_id],
      clientOperationId:crypto.randomUUID()
    }));
    if(!records.length){toast("Mark at least one student's attendance first.");return}
    const queue=store.get("sean_attendance_pending",[]);
    store.set("sean_attendance_pending",queue.concat(records));
    state.attendanceSelections={};
    toast("Attendance saved on this device. It is not marked synced until the server confirms it.");
    if(navigator.onLine&&state.mode==="ONLINE")await syncOfflineRecords();
    else teacher("attendance");
  });
  $("#saveLessonNotes")?.addEventListener("click",async()=>{
    const classId=$("#classSelect")?.value;
    const notes=$("#lessonNotes")?.value.trim();
    if(!classId){toast("Choose a published class first.");return}
    if(!notes){toast("Enter lesson notes before saving.");return}
    const queue=store.get("sean_notes_pending",[]);
    queue.push({classId,notes,clientOperationId:crypto.randomUUID()});
    store.set("sean_notes_pending",queue);
    toast("Lesson notes saved on this device and queued for server sync.");
    if(navigator.onLine&&state.mode==="ONLINE")await syncOfflineRecords();
    else teacher("attendance");
  });
  $("#syncBtn")?.addEventListener("click",syncOfflineRecords);
  document.querySelectorAll("[data-grade]").forEach(button=>button.onclick=()=>gradingModal(button.dataset.grade));
  document.querySelectorAll("[data-open-thread]").forEach(button=>button.onclick=()=>questionModal(button.dataset.openThread));
  document.querySelectorAll("[data-teacher-availability]").forEach(button=>button.onclick=async()=>{
    try{
      await teacherAction("update-availability",{availability:button.dataset.teacherAvailability});
      await refreshTeacher("overview");
      toast("Teaching availability updated.");
    }catch(error){toast(error.message)}
  });
  $("#capacityForm")?.addEventListener("submit",async event=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    try{
      await teacherAction("update-capacity",{capacity:Number(form.get("capacity"))});
      await refreshTeacher("overview");
      toast("Maximum student capacity updated; assignment capacity was rebalanced.");
    }catch(error){toast(error.message)}
  });
  document.querySelectorAll("[data-subject-capacity-form]").forEach(formElement=>{
    formElement.addEventListener("submit",async event=>{
      event.preventDefault();
      const form=new FormData(event.currentTarget);
      try{
        await teacherAction("update-subject-capacity",{
          subjectId:formElement.dataset.subjectCapacityForm,
          capacity:Number(form.get("capacity"))
        });
        await refreshTeacher("overview");
        toast("Subject capacity updated; pending assignments were retried.");
      }catch(error){toast(error.message)}
    });
  });
  document.querySelectorAll("[data-publish-class]").forEach(button=>button.onclick=()=>setClassStatus(button.dataset.publishClass,"published"));
  document.querySelectorAll("[data-archive-class]").forEach(button=>button.onclick=()=>setClassStatus(button.dataset.archiveClass,"archived"));
  document.querySelectorAll("[data-publish-lesson]").forEach(button=>button.onclick=()=>setLessonStatus(button.dataset.publishLesson,"published"));
  document.querySelectorAll("[data-publish-assignment]").forEach(button=>button.onclick=()=>setAssignmentStatus(button.dataset.publishAssignment,"published"));
}

async function setClassStatus(classId,status){
  try{
    await teacherAction("set-class-status",{classId,status});
    await refreshTeacher("classes");
    toast(`Class ${status}.`);
  }catch(error){toast(error.message)}
}

async function setLessonStatus(lessonId,status){
  try{
    await teacherAction("set-lesson-status",{lessonId,status});
    await refreshTeacher("lessons");
    toast(`Lesson ${status}.`);
  }catch(error){toast(error.message)}
}

async function setAssignmentStatus(assignmentId,status){
  try{
    await teacherAction("set-assignment-status",{assignmentId,status});
    await refreshTeacher("assignments");
    toast(`Assignment ${status}.`);
  }catch(error){toast(error.message)}
}

async function syncOfflineRecords(){
  if(!navigator.onLine){toast("Cannot sync while offline");return}
  let attendance=store.get("sean_attendance_pending",[]);
  let notes=store.get("sean_notes_pending",[]);
  if(!attendance.length&&!notes.length){toast("No pending records to sync.");return}
  let confirmed=0;
  let firstFailure="";
  for(const record of attendance){
    try{
      const result=await teacherAction("record-attendance",record);
      if(result.saved){attendance=attendance.filter(item=>item.clientOperationId!==record.clientOperationId);confirmed++}
      else if(!firstFailure)firstFailure="The server did not confirm an attendance record.";
    }catch(error){if(!firstFailure)firstFailure=error.message}
  }
  for(const record of notes){
    try{
      const result=await teacherAction("save-lesson-note",record);
      if(result.saved){notes=notes.filter(item=>item.clientOperationId!==record.clientOperationId);confirmed++}
      else if(!firstFailure)firstFailure="The server did not confirm a lesson note.";
    }catch(error){if(!firstFailure)firstFailure=error.message}
  }
  store.set("sean_attendance_pending",attendance);
  store.set("sean_notes_pending",notes);
  if(confirmed){
    try{await loadTeacherData()}catch(error){toast(`Synced ${confirmed} records; dashboard refresh failed: ${error.message}`);teacher("overview");return}
  }
  toast(`${confirmed} record${confirmed===1?"":"s"} confirmed by the server; ${syncQueueCount()} remain queued.${firstFailure?` ${firstFailure}`:""}`);
  teacher("overview");
}

function modal(title,body){
  document.body.insertAdjacentHTML("beforeend",`<div class="modal-backdrop" id="appModal"><div class="modal"><div class="modal-head"><h2>${title}</h2><button class="modal-close" data-close>×</button></div><div class="modal-body">${body}</div></div></div>`);
  $("#appModal [data-close]").onclick=()=>$("#appModal").remove();
  return $("#appModal");
}

function classModal(){
  const subjects=(state.teacherData?.subjects||[]);
  const m=modal("Add new class",`<form id="classForm"><div class="field"><label for="classTitle">Class title</label><input id="classTitle" name="title" required maxlength="160" placeholder="e.g. Fractions Foundations"></div><div class="field"><label for="classSubject">Teaching subject</label><select id="classSubject" name="subject" required>${subjects.map(item=>`<option value="${item.subject?.id||""}">${escapeHTML(item.subject?.subject_name||"Subject")}</option>`).join("")}</select></div><div class="field"><label for="classTier">Age tier</label><select id="classTier" name="tier"><option>Junior</option><option>Intermediate</option><option>Senior</option></select></div><div class="field"><label for="classFormat">Delivery format</label><select id="classFormat" name="format"><option value="online">Online</option><option value="offline">In person</option><option value="hybrid">Hybrid</option></select></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><div class="field"><label for="classDate">Scheduled date</label><input id="classDate" name="date" type="date" required></div><div class="field"><label for="classTime">Start time</label><input id="classTime" name="time" type="time" required></div></div><div class="field"><label for="classDescription">Description</label><textarea id="classDescription" name="description" maxlength="4000"></textarea></div><button class="btn btn-primary" type="submit" style="width:100%">Save class as draft</button></form>`);
  $("#classForm").onsubmit=async event=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const button=event.submitter;
    button.disabled=true;
    try{
      await teacherAction("create-class",{
        title:String(form.get("title")).trim(),
        subjectId:String(form.get("subject")),
        ageTier:String(form.get("tier")),
        deliveryFormat:String(form.get("format")),
        scheduleAt:new Date(`${form.get("date")}T${form.get("time")}`).toISOString(),
        description:String(form.get("description")||"")
      });
      m.remove();
      await refreshTeacher("classes");
      toast("Class saved as a draft. Publish it when ready to enrol assigned students.");
    }catch(error){toast(error.message);button.disabled=false}
  };
}

function lessonModal(){
  const classes=state.teacherData?.classes||[];
  const m=modal("Create lesson",`<form id="lessonForm"><div class="field"><label for="lessonClass">Class</label><select id="lessonClass" name="classId" required>${classes.map(item=>`<option value="${item.id}">${escapeHTML(item.title)} · ${escapeHTML(item.age_tier)}</option>`).join("")}</select></div><div class="field"><label for="lessonTitle">Lesson title</label><input id="lessonTitle" name="title" required maxlength="160"></div><div class="field"><label for="lessonTopic">Topic</label><input id="lessonTopic" name="topic" required maxlength="200"></div><div class="field"><label for="lessonDescription">Description</label><textarea id="lessonDescription" name="description" maxlength="4000"></textarea></div><div class="field"><label for="lessonVideo">YouTube video link (optional)</label><input id="lessonVideo" name="video" type="url" placeholder="https://youtu.be/VIDEO_ID"><small class="field-help">Paste a YouTube watch, Shorts, or youtu.be link. Students can watch it here or open YouTube.</small></div><div class="field"><label for="lessonTakeaways">Key takeaways (one per line)</label><textarea id="lessonTakeaways" name="takeaways"></textarea></div><hr><h3>Quick check</h3><div class="field"><label for="quizQuestion">Question</label><input id="quizQuestion" name="quizQuestion" required maxlength="1000"></div><div class="field"><label for="quizOptions">Answer options (one per line, 2–8)</label><textarea id="quizOptions" name="quizOptions" required></textarea></div><div class="field"><label for="quizAnswer">Correct option number (starts at 1)</label><input id="quizAnswer" name="quizAnswer" type="number" min="1" max="8" required></div><div class="field"><label for="quizExplanation">Explanation</label><textarea id="quizExplanation" name="quizExplanation" maxlength="1500"></textarea></div><div style="display:flex;gap:10px"><button class="btn btn-outline" type="button" id="draftLesson">Save draft</button><button class="btn btn-primary" type="submit">Publish lesson</button></div></form>`);
  const saveLesson=async(publish)=>{
    const form=$("#lessonForm");
    if(!form.reportValidity())return;
    const values=new FormData(form);
    const options=String(values.get("quizOptions")).split(/\r?\n/).map(value=>value.trim()).filter(Boolean);
    const answer=Number(values.get("quizAnswer"))-1;
    const videoUrl=String(values.get("video")||"").trim();
    if(options.length<2||options.length>8||answer<0||answer>=options.length){toast("Provide 2–8 options and a correct option number within that list.");return}
    if(videoUrl&&!youtubeVideoId(videoUrl)){toast("Enter a valid YouTube video URL, such as youtube.com/watch or youtu.be.");return}
    const button=publish?form.querySelector('[type="submit"]'):$("#draftLesson");
    button.disabled=true;
    try{
      await teacherAction("create-lesson",{
        classId:String(values.get("classId")),
        title:String(values.get("title")).trim(),
        topic:String(values.get("topic")).trim(),
        description:String(values.get("description")||""),
        videoUrl:videoUrl||null,
        takeaways:String(values.get("takeaways")||"").split(/\r?\n/).map(value=>value.trim()).filter(Boolean),
        quiz:{question:String(values.get("quizQuestion")).trim(),options,answer,explanation:String(values.get("quizExplanation")||"").trim()},
        publish
      });
      m.remove();
      await refreshTeacher("lessons");
      toast(publish?"Lesson published to eligible students.":"Lesson saved as a draft.");
    }catch(error){toast(error.message);button.disabled=false}
  };
  $("#lessonForm").onsubmit=event=>{event.preventDefault();saveLesson(true)};
  $("#draftLesson").onclick=()=>saveLesson(false);
}

function assignmentModal(){
  const classes=state.teacherData?.classes||[];
  const m=modal("Create assignment",`<form id="assignmentForm"><div class="field"><label for="assignmentClass">Class</label><select id="assignmentClass" name="classId" required>${classes.map(item=>`<option value="${item.id}">${escapeHTML(item.title)} · ${escapeHTML(item.age_tier)}</option>`).join("")}</select></div><div class="field"><label for="assignmentTitle">Assignment title</label><input id="assignmentTitle" name="title" required maxlength="160"></div><div class="field"><label for="assignmentInstructions">Instructions</label><textarea id="assignmentInstructions" name="instructions" maxlength="10000"></textarea></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><div class="field"><label for="assignmentDueDate">Due date</label><input id="assignmentDueDate" name="dueDate" type="date" required></div><div class="field"><label for="assignmentDueTime">Due time</label><input id="assignmentDueTime" name="dueTime" type="time" required></div></div><div class="field"><label for="maximumScore">Maximum score</label><input id="maximumScore" name="maximumScore" type="number" min="1" max="10000" required value="100"></div><div style="display:flex;gap:10px"><button class="btn btn-outline" type="button" id="draftAssignment">Save draft</button><button class="btn btn-primary" type="submit">Publish assignment</button></div></form>`);
  const saveAssignment=async(publish)=>{
    const form=$("#assignmentForm");
    if(!form.reportValidity())return;
    const values=new FormData(form);
    const button=publish?form.querySelector('[type="submit"]'):$("#draftAssignment");
    button.disabled=true;
    try{
      await teacherAction("create-assignment",{
        classId:String(values.get("classId")),
        title:String(values.get("title")).trim(),
        instructions:String(values.get("instructions")||""),
        dueAt:new Date(`${values.get("dueDate")}T${values.get("dueTime")}`).toISOString(),
        maximumScore:Number(values.get("maximumScore")),
        publish
      });
      m.remove();
      await refreshTeacher("assignments");
      toast(publish?"Assignment published to your class.":"Assignment saved as a draft.");
    }catch(error){toast(error.message);button.disabled=false}
  };
  $("#assignmentForm").onsubmit=event=>{event.preventDefault();saveAssignment(true)};
  $("#draftAssignment").onclick=()=>saveAssignment(false);
}

function gradingModal(submissionId){
  const data=state.teacherData||{};
  const submission=(data.submissions||[]).find(item=>item.id===submissionId);
  const assignment=(data.assignments||[]).find(item=>item.id===submission?.assignment_id);
  if(!submission||!assignment)return;
  const m=modal("Grade submission",`<div class="panel" style="border:0;padding:0"><strong>${escapeHTML(submission.student?.full_name||"Student")}</strong><p>${escapeHTML(assignment.title)} · Maximum score ${Number(assignment.maximum_score)}</p><div class="faq-item"><strong>Student response</strong><p>${escapeHTML(submission.submission_content)}</p>${submission.attachment_url?`<p>Resource link: ${escapeHTML(submission.attachment_url)}</p>`:""}</div><div class="field"><label for="gradeScore">Score</label><input id="gradeScore" type="number" min="0" max="${Number(assignment.maximum_score)}" step="0.01" required></div><div class="field"><label for="gradeFeedback">Feedback</label><textarea id="gradeFeedback" maxlength="4000"></textarea></div><button class="btn btn-primary" id="publishGrade" style="width:100%">Publish grade</button></div>`);
  $("#publishGrade").onclick=async()=>{
    const score=Number($("#gradeScore").value);
    if(!Number.isFinite(score)||score<0||score>Number(assignment.maximum_score)){toast("Score must be between zero and the maximum score.");return}
    const button=$("#publishGrade");button.disabled=true;
    try{
      await teacherAction("grade-submission",{submissionId,score,feedback:$("#gradeFeedback").value});
      m.remove();
      await refreshTeacher("grading");
      toast("Grade published to the student's gradebook.");
    }catch(error){toast(error.message);button.disabled=false}
  };
}

function questionModal(questionId){
  const question=(state.teacherData?.questions||[]).find(item=>item.id===questionId);
  if(!question)return;
  const thread=(question.teacher_replies||[]).map(reply=>`<div class="faq-item"><strong>Your reply · ${escapeHTML(formatDate(reply.created_at))}</strong><p>${escapeHTML(reply.reply)}</p></div>`).join("");
  const m=modal("Student question",`<div class="faq-item"><strong>${escapeHTML(question.student?.full_name||"Student")} · ${escapeHTML(question.subject?.subject_name||"")}</strong><p>${escapeHTML(question.question)}</p></div>${thread}<div class="field"><label for="teacherReply">Teacher reply</label><textarea id="teacherReply" maxlength="4000" placeholder="Write a clear, supportive explanation"></textarea></div><button class="btn btn-primary" id="sendReply" style="width:100%">Send reply</button>${question.status==="open"?`<button class="btn btn-outline" id="resolveQuestion" style="width:100%;margin-top:8px">Mark resolved</button>`:""}`);
  $("#sendReply").onclick=async()=>{
    const reply=$("#teacherReply").value.trim();
    if(!reply){toast("Enter a reply");return}
    const button=$("#sendReply");button.disabled=true;
    try{
      await teacherAction("reply-question",{questionId,reply});
      m.remove();
      await refreshTeacher("questions");
      toast("Reply sent to the student.");
    }catch(error){toast(error.message);button.disabled=false}
  };
  $("#resolveQuestion")?.addEventListener("click",async()=>{
    try{
      await teacherAction("resolve-question",{questionId});
      m.remove();
      await refreshTeacher("questions");
      toast("Question marked resolved.");
    }catch(error){toast(error.message)}
  });
}

function enhanceCustomSelects(root=document){
  root.querySelectorAll("select:not(.native-select)").forEach(select=>{
    const wrapper=document.createElement("div");
    wrapper.className="custom-select";
    select.parentNode.insertBefore(wrapper,select);
    wrapper.appendChild(select);
    select.classList.add("native-select");
    select.tabIndex=-1;

    const trigger=document.createElement("button");
    trigger.type="button";
    trigger.className="custom-select-trigger";
    trigger.setAttribute("aria-haspopup","listbox");
    trigger.setAttribute("aria-expanded","false");
    const label=select.getAttribute("aria-label")||select.closest(".field")?.querySelector("label")?.textContent||select.id||"Select an option";
    trigger.setAttribute("aria-label",label);
    trigger.dataset.selectTrigger="";

    const text=document.createElement("span");
    text.className="custom-select-value";
    const caret=document.createElement("span");
    caret.className="custom-select-caret";
    caret.setAttribute("aria-hidden","true");
    caret.textContent="⌄";
    trigger.append(text,caret);

    const popup=document.createElement("div");
    popup.className="custom-select-popup";
    popup.setAttribute("role","listbox");
    popup.setAttribute("aria-label",label);
    popup.hidden=true;
    popup.dataset.selectPopup="";
    wrapper.append(trigger,popup);

    const update=()=>{
      const selected=select.options[select.selectedIndex];
      text.textContent=selected?.textContent||"Choose an option";
      trigger.setAttribute("aria-valuetext",text.textContent);
      popup.replaceChildren();
      Array.from(select.options).forEach(option=>{
        const item=document.createElement("button");
        item.type="button";
        item.className="custom-select-option";
        item.textContent=option.textContent;
        item.dataset.selectOption=option.value;
        item.setAttribute("role","option");
        item.setAttribute("aria-selected",String(option.selected));
        item.disabled=option.disabled;
        popup.appendChild(item);
      });
    };
    select.addEventListener("change",update);
    update();
  });
}

function closeCustomSelects(){
  document.querySelectorAll(".custom-select.open").forEach(wrapper=>{
    wrapper.classList.remove("open");
    const trigger=wrapper.querySelector(".custom-select-trigger");
    const popup=wrapper.querySelector(".custom-select-popup");
    trigger?.setAttribute("aria-expanded","false");
    if(popup) popup.hidden=true;
  });
}

document.addEventListener("click",e=>{
  const trigger=e.target.closest("[data-select-trigger]");
  const option=e.target.closest("[data-select-option]");
  if(trigger){
    const wrapper=trigger.closest(".custom-select");
    const shouldOpen=!wrapper.classList.contains("open");
    closeCustomSelects();
    if(shouldOpen){
      wrapper.classList.add("open");
      trigger.setAttribute("aria-expanded","true");
      wrapper.querySelector(".custom-select-popup").hidden=false;
    }
    return;
  }
  if(option){
    const wrapper=option.closest(".custom-select");
    const select=wrapper.querySelector("select");
    select.value=option.dataset.selectOption;
    select.dispatchEvent(new Event("change",{bubbles:true}));
    closeCustomSelects();
    wrapper.querySelector(".custom-select-trigger")?.focus();
    return;
  }
  if(!e.target.closest(".custom-select")) closeCustomSelects();
});

document.addEventListener("keydown",e=>{
  const wrapper=e.target.closest(".custom-select");
  if(!wrapper)return;
  const trigger=wrapper.querySelector(".custom-select-trigger");
  const options=Array.from(wrapper.querySelectorAll(".custom-select-option:not(:disabled)"));
  if(e.key==="ArrowDown"||e.key==="Enter"||e.key===" "){
    e.preventDefault();
    if(!wrapper.classList.contains("open")){
      trigger.click();
      options[0]?.focus();
    }else{
      const index=options.indexOf(document.activeElement);
      options[Math.min(index+1,options.length-1)]?.focus();
    }
  }else if(e.key==="ArrowUp"&&wrapper.classList.contains("open")){
    e.preventDefault();
    const index=options.indexOf(document.activeElement);
    options[Math.max(0,index-1)]?.focus();
  }else if(e.key==="Escape"){
    closeCustomSelects();
    trigger.focus();
  }
});

new MutationObserver(records=>{
  records.forEach(record=>record.addedNodes.forEach(node=>{
    if(node.nodeType===Node.ELEMENT_NODE) enhanceCustomSelects(node);
  }));
}).observe(document.body,{childList:true,subtree:true});
enhanceCustomSelects(document);


function tutorApplication(){
  landingObserver?.disconnect();
  app.innerHTML = `
  <div class="shell public-site tutor-application-page">
    <header class="topbar"><div class="topbar-inner">
      <a class="brand" href="/" aria-label="Sean Online School home"><span class="brand-mark"><img class="school-logo" src="/assets/sean-school-logo.svg" alt="" /></span><span>Sean Online School</span></a>
      <a class="btn btn-outline tutor-home-link" href="/">Back to home</a>
    </div></header>
    <main class="tutor-application-main">
      <section class="tutor-application-intro">
        <div class="eyebrow">Teach with us</div>
        <h1>Help young minds grow.</h1>
        <p>We are looking for thoughtful, dependable educators who can make learning clear, engaging and encouraging for students aged 5–16.</p>
        <div class="tutor-value-list">
          <div><span>01</span><div><strong>Share your strengths</strong><p>Tell us the subjects, age groups and lesson formats you are confident teaching.</p></div></div>
          <div><span>02</span><div><strong>Set your expectations</strong><p>Choose your preferred pay schedule and share a salary expectation.</p></div></div>
          <div><span>03</span><div><strong>We review your application</strong><p>Our school team will review your details and contact you about the next steps.</p></div></div>
        </div>
        <div class="tutor-note"><strong>A note before you apply</strong><p>This form is an application, not an automatic teacher account. Teaching access is provided after the school has reviewed and approved an application.</p></div>
      </section>
      <section class="tutor-form-card">
        <div class="tutor-form-heading"><div class="eyebrow">Tutor application</div><h2>Tell us about yourself</h2><p>Complete the details below. Fields marked with an asterisk are required.</p></div>
        <form id="tutorApplicationForm">
          <input type="text" name="website" class="tutor-honeypot" tabindex="-1" autocomplete="off" aria-hidden="true">
          <div class="tutor-form-section"><h3>01 <span>Personal details</span></h3>
            <div class="tutor-fields two">
              <div class="field"><label for="tutorName">Full name *</label><input id="tutorName" name="full_name" autocomplete="name" maxlength="120" required placeholder="Your full name"></div>
              <div class="field"><label for="tutorEmail">Email address *</label><input id="tutorEmail" name="email" type="email" autocomplete="email" maxlength="254" required placeholder="you@example.com"></div>
              <div class="field"><label for="tutorPhone">Phone number *</label><input id="tutorPhone" name="phone" type="tel" autocomplete="tel" maxlength="40" required placeholder="+234"></div>
              <div class="field"><label for="tutorLocation">City and state *</label><input id="tutorLocation" name="location" autocomplete="address-level2" maxlength="160" required placeholder="e.g. Lagos, Nigeria"></div>
            </div>
          </div>
          <div class="tutor-form-section"><h3>02 <span>Professional background</span></h3>
            <div class="field"><label for="tutorQualifications">Qualifications and relevant certifications *</label><textarea id="tutorQualifications" name="qualifications" required minlength="2" maxlength="3000" placeholder="Share your degree, teaching certificates, training or other relevant qualifications."></textarea></div>
            <div class="field tutor-experience-field"><label for="tutorExperience">Years of teaching or tutoring experience *</label><input id="tutorExperience" name="experience_years" type="number" min="0" max="60" step="0.5" required value="0"><span class="field-help">Include classroom, online, private tutoring or relevant mentoring experience.</span></div>
          </div>
          <div class="tutor-form-section"><h3>03 <span>What you can offer</span></h3>
            <fieldset class="tutor-choice-group"><legend>Which subjects can you teach? *</legend><p>Select every subject you are comfortable teaching.</p><div class="tutor-choice-grid">
              <label class="tutor-check"><input type="checkbox" name="subjects" value="Mathematics"><span>Mathematics</span></label>
              <label class="tutor-check"><input type="checkbox" name="subjects" value="English Language"><span>English Language</span></label>
              <label class="tutor-check"><input type="checkbox" name="subjects" value="Basic Science"><span>Basic Science</span></label>
              <label class="tutor-check"><input type="checkbox" name="subjects" value="Computer Studies"><span>Computer Studies</span></label>
              <label class="tutor-check"><input type="checkbox" name="subjects" value="Social Studies"><span>Social Studies</span></label>
              <label class="tutor-check"><input type="checkbox" name="subjects" value="Creative Arts"><span>Creative Arts</span></label>
              <label class="tutor-check"><input type="checkbox" name="subjects" value="Yoruba"><span>Yoruba</span></label>
              <label class="tutor-check"><input type="checkbox" name="subjects" value="French"><span>French</span></label>
            </div></fieldset>
            <fieldset class="tutor-choice-group"><legend>Which age groups can you support? *</legend><div class="tutor-choice-grid">
              <label class="tutor-check"><input type="checkbox" name="age_groups" value="Ages 5–8"><span>Ages 5–8</span></label>
              <label class="tutor-check"><input type="checkbox" name="age_groups" value="Ages 9–12"><span>Ages 9–12</span></label>
              <label class="tutor-check"><input type="checkbox" name="age_groups" value="Ages 13–16"><span>Ages 13–16</span></label>
            </div></fieldset>
            <fieldset class="tutor-choice-group"><legend>What teaching formats can you offer? *</legend><p>Select all that apply.</p><div class="tutor-choice-grid">
              <label class="tutor-check"><input type="checkbox" name="teaching_formats" value="Live one-to-one lessons"><span>Live one-to-one lessons</span></label>
              <label class="tutor-check"><input type="checkbox" name="teaching_formats" value="Small-group lessons"><span>Small-group lessons</span></label>
              <label class="tutor-check"><input type="checkbox" name="teaching_formats" value="Recorded lessons"><span>Recorded lessons</span></label>
              <label class="tutor-check"><input type="checkbox" name="teaching_formats" value="Assignments and feedback"><span>Assignments and feedback</span></label>
            </div></fieldset>
            <div class="field"><label for="tutorApproach">How would you describe your teaching approach? *</label><textarea id="tutorApproach" name="teaching_approach" required minlength="20" maxlength="3000" placeholder="How do you explain difficult ideas, keep learners engaged and check that they understand?"></textarea></div>
            <div class="field"><label for="tutorAvailability">Your availability *</label><textarea id="tutorAvailability" name="availability" required maxlength="500" placeholder="Mention your available days, preferred hours and time zone."></textarea></div>
            <div class="field"><label for="tutorPortfolio">Portfolio, LinkedIn or teaching sample link <span class="optional-label">Optional</span></label><input id="tutorPortfolio" name="portfolio_url" type="url" maxlength="500" placeholder="https://"></div>
          </div>
          <div class="tutor-form-section tutor-pay-section"><h3>04 <span>Pay expectations</span></h3>
            <p class="tutor-pay-intro">Set an amount that reflects your experience and the teaching support you can provide.</p>
            <div class="tutor-salary-head"><label for="tutorSalary">Your salary expectation</label><output id="tutorSalaryOutput" for="tutorSalary" aria-live="polite">₦40,000 / month</output></div>
            <input id="tutorSalary" class="tutor-salary-slider" type="range" name="monthly_salary_expectation" min="10000" max="120000" step="2500" value="40000">
            <div class="tutor-slider-ends"><span>Adjust to your expectation</span><span>Drag to set</span></div>
            <fieldset class="tutor-frequency"><legend>Preferred payment schedule</legend>
              <label><input type="radio" name="pay_frequency" value="monthly" checked><span><strong>Monthly</strong><small>Paid once a month</small></span></label>
              <label><input type="radio" name="pay_frequency" value="weekly"><span><strong>Weekly</strong><small id="tutorWeeklyHint">Estimated weekly equivalent</small></span></label>
            </fieldset>
            <p class="tutor-pay-footnote" id="tutorPayFootnote">You can adjust this amount before submitting. Your preference will be considered during the application review.</p>
          </div>
          <div class="tutor-submit-area"><label class="tutor-consent"><input type="checkbox" name="consent" required><span>I confirm that the information provided is accurate and may be used by Sean Online School to review my tutor application.</span></label><div class="tutor-form-feedback" id="tutorFormFeedback" role="status" aria-live="polite"></div><button class="btn btn-primary tutor-submit" type="submit">Submit tutor application</button><p>Your details are sent securely to the school team for review.</p></div>
        </form>
      </section>
    </main>
    <footer class="tutor-page-footer"><span>© 2026 Sean Online School</span><a href="/">Return to the school homepage</a></footer>
  </div>`;
  applyTheme("warm");
  const form=$("#tutorApplicationForm");
  const slider=$("#tutorSalary");
  const output=$("#tutorSalaryOutput");
  const weeklyHint=$("#tutorWeeklyHint");
  const payFootnote=$("#tutorPayFootnote");
  const money=value=>"₦"+Number(value).toLocaleString("en-NG");
  const updatePay=()=>{
    const monthly=Number(slider.value);
    const frequency=form.querySelector('input[name="pay_frequency"]:checked')?.value||"monthly";
    const weekly=Math.round(monthly*12/52/100)*100;
    output.textContent=money(frequency==="weekly"?weekly:monthly)+(frequency==="weekly"?" / week":" / month");
    weeklyHint.textContent="Approx. "+money(weekly)+" each week";
    payFootnote.textContent=frequency==="weekly"
      ?"The weekly figure is an estimate based on your monthly expectation. Your preferred schedule will be considered during the application review."
      :"You can adjust this amount before submitting. Your preference will be considered during the application review.";
  };
  slider.addEventListener("input",updatePay);
  form.querySelectorAll('input[name="pay_frequency"]').forEach(el=>el.addEventListener("change",updatePay));
  updatePay();
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!form.reportValidity())return;
    const checked=name=>Array.from(form.querySelectorAll('input[name="'+name+'"]:checked')).map(el=>el.value);
    const payload={
      full_name:form.elements.full_name.value.trim(),email:form.elements.email.value.trim(),
      phone:form.elements.phone.value.trim(),location:form.elements.location.value.trim(),
      qualifications:form.elements.qualifications.value.trim(),experience_years:Number(form.elements.experience_years.value),
      subjects:checked("subjects"),age_groups:checked("age_groups"),teaching_formats:checked("teaching_formats"),
      teaching_approach:form.elements.teaching_approach.value.trim(),availability:form.elements.availability.value.trim(),
      portfolio_url:form.elements.portfolio_url.value.trim(),monthly_salary_expectation:Number(slider.value),
      pay_frequency:form.querySelector('input[name="pay_frequency"]:checked')?.value||"monthly",website:form.elements.website.value
    };
    const button=form.querySelector('[type="submit"]'),feedback=$("#tutorFormFeedback");
    button.disabled=true;button.textContent="Submitting application…";feedback.textContent="";feedback.className="tutor-form-feedback";
    try{
      const response=await fetch("/api/tutor-application",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.error||"We could not submit your application. Please try again.");
      form.innerHTML='<div class="tutor-success"><span class="tutor-success-mark" aria-hidden="true">✓</span><div class="eyebrow">Application received</div><h2>Thank you for applying.</h2><p class="tutor-success-message"></p><a class="btn btn-primary" href="/">Return to home</a></div>';
      form.querySelector(".tutor-success-message").textContent=result.message||"Your application has been received. Our school team will review your details and contact you.";
      window.scrollTo({top:0,behavior:"smooth"});
    }catch(error){
      feedback.textContent=error.message||"Something went wrong. Please try again.";
      feedback.classList.add("is-error");button.disabled=false;button.textContent="Submit tutor application";
    }
  });
}

function handleRoute(){
  const hash=location.hash;
  const path=location.pathname;
  if(path==="/become-a-tutor"||path==="/become-a-tutor/"){tutorApplication();return;}
  if(path==="/teacher"||path==="/teacher/"){
    if(state.user?.role==="Teacher") teacher("overview");
    else auth("login","Teacher");
    return;
  }
  if(path==="/admin"||path==="/admin/"){
    if(state.user?.role==="Operations") operations("teachers");
    else auth("login","Operations");
    return;
  }
  if(new URLSearchParams(location.search).get("payment_callback")==="1"){
    paymentCallback();
    return;
  }
  if(hash==="#login") auth("login","Student");
  else if(hash==="#teacher-login") auth("login","Teacher");
  else if(hash==="#operations-login") auth("login","Operations");
  else if(hash==="#register") auth("register");
  else if(hash==="#checkout") checkout();
  else if(state.user?.role==="Teacher") teacher("overview");
  else if(state.user?.role==="Operations") operations("teachers");
  else if(state.user?.role==="Student") student("dashboard");
  else landing();
}

async function initializeApp(){
  if(new URLSearchParams(location.search).get("payment_callback")==="1"){
    await paymentCallback();
    return;
  }
  try{
    const result=await apiRequest("/api/auth/session");
    if(result.role==="Student"){
      const data=await loadStudentData();
      state.user={role:result.role,...data.profile};
    }else if(result.role==="Teacher"){
      const data=await loadTeacherData();
      state.user={role:result.role,...data.profile,email:result.profile.email||""};
    }else{
      await loadOperationsData();
      state.user={role:result.role,...result.profile};
    }
  }catch(error){
    state.user=null;
    lessons=[];
    if(error.status!==401&&error.status!==403) toast("Student services could not be reached. Sign-in and enrollment need the server to be available.");
  }
  state.sessionChecked=true;
  handleRoute();
}

document.addEventListener("click",e=>{
  const quizTrigger=e.target.closest("[data-quiz-subject]");
  if(quizTrigger){openSubjectQuiz(quizTrigger.dataset.quizSubject);return;}
  const themeChoice=e.target.closest("[data-theme-choice]");
  if(themeChoice){applyTheme(themeChoice.dataset.themeChoice);toast("Theme updated");}
  const action=e.target.closest("[data-action]")?.dataset.action;
  if(e.target.closest(".nav-links")){
    const nav=$("#navLinks");
    const menu=$(".menu-btn");
    nav?.classList.remove("open");
    menu?.classList.remove("active");
    menu?.setAttribute("aria-expanded","false");
  }
  if(action==="login"||action==="student-login"){location.hash="#login"}
  if(action==="teacher-login"){location.hash="#teacher-login"}
  if(action==="operations-login"){location.hash="#operations-login"}
  if(action==="register"){
    if(location.hash==="#register") auth("register");
    else location.hash="#register";
  }
  if(action==="landing"){location.hash="";handleRoute()}
  if(action==="menu"){
    const menu=e.target.closest(".menu-btn");
    const open=$("#navLinks").classList.toggle("open");
    menu.classList.toggle("active",open);
    menu.setAttribute("aria-expanded",String(open));
    menu.setAttribute("aria-label",open?"Close navigation":"Open navigation");
  }
  if(action==="sidebar"){
    const sidebar=$("#sidebar");
    const button=e.target.closest(".mobile-menu");
    const open=sidebar?.classList.toggle("open");
    button?.classList.toggle("active",open);
    button?.setAttribute("aria-expanded",String(open));
    button?.setAttribute("aria-label",open?"Close sidebar":"Open sidebar");
    document.querySelector(".sidebar-backdrop")?.classList.toggle("open",open);
  }
  if(action==="sidebar-close"){
    $("#sidebar")?.classList.remove("open");
    $(".mobile-menu")?.classList.remove("active");
    $(".mobile-menu")?.setAttribute("aria-expanded","false");
    document.querySelector(".sidebar-backdrop")?.classList.remove("open");
  }
  if(action==="verify-payment"){paymentCallback(state.paymentReference)}
  if(action==="logout"){
    state.user=null;
    lessons=[];
    state.studentData=null;
    state.teacherData=null;
    state.operationsData=null;
    state.pendingStudent=null;
    state.pendingPassword="";
    localStorage.removeItem("sean_user");
    apiRequest("/api/auth/logout",{method:"POST"}).catch(error=>toast(error.message)).finally(()=>{
      location.hash="";
      landing();
    });
  }
});

window.addEventListener("hashchange",handleRoute);
window.addEventListener("online",()=>{
  state.online=true;
  toast("Connection restored");
  if(state.user?.role==="Teacher")syncOfflineRecords();
});
window.addEventListener("offline",()=>{
  state.online=false;
  toast(state.user?.role==="Teacher"&&state.mode==="ONLINE"
    ?"Connection lost. Online tools are unavailable; teacher records remain local."
    :"Offline mode active");
  if(state.user?.role==="Teacher")teacher("overview");
});

document.addEventListener("keydown",e=>{
  if(e.key!=="Escape")return;
  $("#navLinks")?.classList.remove("open");
  $(".menu-btn")?.classList.remove("active");
  $(".menu-btn")?.setAttribute("aria-expanded","false");
  $("#sidebar")?.classList.remove("open");
  $(".mobile-menu")?.classList.remove("active");
  $(".mobile-menu")?.setAttribute("aria-expanded","false");
  document.querySelector(".sidebar-backdrop")?.classList.remove("open");
});

if("serviceWorker" in navigator && location.protocol!=="file:"){
  window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js?v=20261225-sean-refresh-3").catch(()=>{}));
}

initializeApp();
