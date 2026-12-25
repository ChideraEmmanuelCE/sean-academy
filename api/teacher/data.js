const c=require("../_lib/core");
const inList=ids=>"in.("+ids.join(",")+")";
module.exports=async function(req,res){
  try {
    if(!c.method(req,"GET")) return;
    const user=await c.requireUser(req,res,["Teacher"]); if(!user)return;
    const tp=await c.one("teacher_profiles","user_id=eq."+user.id+"&select=*");
    if(!tp)return c.fail(res,403,"Teacher profile not found.");
    const [subjectRows,classes,links,notifications,walletTransactions,walletSummary]=await Promise.all([
      c.select("teacher_subject_capacity","teacher_id=eq."+user.id+"&select=*"),
      c.select("classes","teacher_id=eq."+user.id+"&order=schedule_at.asc&select=*"),
      c.select("assignments","teacher_id=eq."+user.id+"&status=eq.active&select=*"),
      c.select("notifications","user_id=eq."+user.id+"&order=created_at.desc&limit=30&select=*"),
      c.select("teacher_wallet_transactions","teacher_id=eq."+user.id+"&order=created_at.desc&limit=50&select=*"),
      c.one("teacher_wallets","teacher_id=eq."+user.id+"&select=*"),
      c.one("teacher_wallets","teacher_id=eq."+user.id+"&select=*")
    ]);
    const classIds=classes.map(x=>x.id), studentIds=[...new Set(links.map(x=>x.student_id))];
    const [enrollments,students,subjects,taskRows,lessonRows,questionRows,attendanceRows,noteRows]=await Promise.all([
      classIds.length?c.select("class_enrollments","class_id="+inList(classIds)+"&select=*"):[],
      studentIds.length?c.select("profiles","id="+inList(studentIds)+"&select=id,full_name,email"):[],
      c.select("subjects","select=*"),
      classIds.length?c.select("class_assignments","class_id="+inList(classIds)+"&order=due_at.asc&select=*"):[],
      classIds.length?c.select("lessons","class_id="+inList(classIds)+"&order=created_at.desc&select=*"):[],
      studentIds.length?c.select("questions","student_id="+inList(studentIds)+"&order=created_at.desc&select=*"):[],
      classIds.length?c.select("attendance","class_id="+inList(classIds)+"&order=attended_on.desc&select=*"):[],
      classIds.length?c.select("lesson_notes","class_id="+inList(classIds)+"&order=created_at.desc&select=*"):[]
    ]);
    const subjectMap=Object.fromEntries(subjects.map(x=>[x.id,{...x,subject_name:x.name}]));
    const classMap=Object.fromEntries(classes.map(x=>[x.id,x]));
    const studentMap=Object.fromEntries(students.map(x=>[x.id,x]));
    const studentProfiles=studentIds.length?await c.select("student_profiles","user_id="+inList(studentIds)+"&select=*"):[];
    const studentProfileMap=Object.fromEntries(studentProfiles.map(x=>[x.user_id,x]));
    const studentShape=id=>{const p=studentMap[id]||{},sp=studentProfileMap[id]||{};return{...p,age_tier:sp.age_at_registration?c.ageTier(Number(sp.age_at_registration)):""};};
    const classEnrollments=enrollments.map(x=>({...x,student:studentShape(x.student_id)}));
    const teacherSubjects=subjectRows.map(x=>({...x,subject:subjectMap[x.subject_id]||null}));
    const lessons=lessonRows.map(x=>({...x,subject:subjectMap[x.subject_id]||null,class:classMap[x.class_id]||null,topic:x.topic||"",takeaways:x.takeaways||[],quiz:x.quiz||{question:"",options:[]},status:x.status|| (x.is_published?"published":"draft")}));
    const submissions=taskRows.length?await c.select("assignment_submissions","assignment_id="+inList(taskRows.map(x=>x.id))+"&order=submitted_at.desc&select=*"):[];
    const grades=submissions.length?await c.select("grades","submission_id="+inList(submissions.map(x=>x.id))+"&select=*"):[];
    const replies=questionRows.length?await c.select("teacher_replies","question_id="+inList(questionRows.map(x=>x.id))+"&order=created_at.asc&select=*"):[];
    const questions=questionRows.map(x=>({...x,status:x.status||"open",student:studentShape(x.student_id),subject:subjectMap[x.subject_id]||null,teacher_replies:replies.filter(r=>r.question_id===x.id)}));
    const assignments=taskRows.map(x=>({...x,subject:subjectMap[x.subject_id]||null}));
    const profile=c.publicProfile(user.profile,{accountStatus:tp.status,availabilityStatus:tp.availability_status||"available",maximumStudentCapacity:Number(tp.student_capacity||30),bio:tp.bio||""});
    const wallet=walletSummary||{balance_kobo:0,total_earned_kobo:0,total_paid_kobo:0};
    return c.send(res,200,{profile,wallet:{earned_kobo:Number(wallet.total_earned_kobo||0),balance_kobo:Number(wallet.balance_kobo||0),paid_kobo:Number(wallet.total_paid_kobo||0),transactions:walletTransactions},subjects:teacherSubjects,teacher_subjects:teacherSubjects,classes:classes.map(x=>({...x,subject:subjectMap[x.subject_id]||null})),students:links.map(x=>({student_id:x.student_id,student:studentShape(x.student_id)})),classEnrollments,lessons,assignments,submissions,grades,questions,attendance:attendanceRows.map(x=>({...x,class_id:x.class_id,attendance_status:x.status})),lessonNotes:noteRows,notifications:notifications.map(x=>({...x,read_at:x.is_read?x.created_at:null}))});
  } catch(e) { return c.fail(res,e.status||500,e.message||"Could not load teacher data."); }
};