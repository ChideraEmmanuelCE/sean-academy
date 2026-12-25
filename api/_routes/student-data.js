const c=require("../_lib/core");
const inList=ids=>"in.("+ids.join(",")+")";
module.exports=async function(req,res){
  try {
    if(!c.method(req,"GET")) return;
    const user=await c.requireUser(req,res,["Student"]); if(!user)return;
    const [sp,subs,links,teacherLinks,notifications,questions,progress]=await Promise.all([
      c.one("student_profiles","user_id=eq."+user.id+"&select=*"),
      c.select("student_subjects","student_id=eq."+user.id+"&select=*"),
      c.select("assignments","student_id=eq."+user.id+"&status=eq.active&select=*"),
      c.select("class_enrollments","student_id=eq."+user.id+"&select=*"),
      c.select("notifications","user_id=eq."+user.id+"&order=created_at.desc&limit=30&select=*"),
      c.select("questions","student_id=eq."+user.id+"&order=created_at.desc&select=*"),
      c.select("lesson_progress","student_id=eq."+user.id+"&select=*")
    ]);
    const subjectIds=[...new Set(subs.map(x=>x.subject_id))], teacherIds=[...new Set(links.map(x=>x.teacher_id).filter(Boolean))], classIds=[...new Set(teacherLinks.map(x=>x.class_id))];
    const [subjectRows,teacherProfiles,classRows,submissionRows]=await Promise.all([
      subjectIds.length?c.select("subjects","id="+inList(subjectIds)+"&select=*"):[],
      teacherIds.length?c.select("profiles","id="+inList(teacherIds)+"&select=id,full_name,email"):[],
      classIds.length?c.select("classes","id="+inList(classIds)+"&status=eq.published&select=*"):[],
      c.select("assignment_submissions","student_id=eq."+user.id+"&select=*")
    ]);
    const age=Number(sp?.age_at_registration||16);
    const lessons=subjectIds.length?await c.select("lessons","subject_id="+inList(subjectIds)+"&is_published=eq.true&age_min=lte."+age+"&age_max=gte."+age+"&select=*&order=created_at.desc"):[];
    const classTaskRows=classIds.length?await c.select("class_assignments","class_id="+inList(classIds)+"&status=eq.published&select=*"):[];
    const taskIds=classTaskRows.map(x=>x.id);
    const gradeRows=submissionRows.length?await c.select("grades","submission_id="+inList(submissionRows.map(x=>x.id))+"&select=*"):[];
    const replyRows=questions.length?await c.select("teacher_replies","question_id="+inList(questions.map(x=>x.id))+"&select=*&order=created_at.asc"):[];
    const profileMap=Object.fromEntries(teacherProfiles.map(x=>[x.id,x]));
    const subjectMap=Object.fromEntries(subjectRows.map(x=>[x.id,{...x,subject_name:x.name}]));
    const classMap=Object.fromEntries(classRows.map(x=>[x.id,x]));
    const teacherAssignments=links.map(x=>({ ...x,teacher:x.teacher_id?profileMap[x.teacher_id]||null:null,subject:subjectMap[x.subject_id]||null,assignment_status:x.assignment_status||"pending_assignment"}));
    const classes=classRows.map(x=>({...x,subject:subjectMap[x.subject_id]||null,teacher:profileMap[x.teacher_id]||null}));
    const lessonList=lessons.map(x=>({...x,subject:subjectMap[x.subject_id]||null,class:classMap[x.class_id]||null,topic:x.topic||"",takeaways:x.takeaways||[],quiz:(()=>{const q={...(x.quiz||{question:"",options:[]})};delete q.answer;return q;})()}));
    const submissionsByTask=Object.fromEntries(submissionRows.map(x=>[x.assignment_id,x]));
    const gradesBySubmission=Object.fromEntries(gradeRows.map(x=>[x.submission_id,x]));
    const assignments=classTaskRows.map(x=>{const submission=submissionsByTask[x.id]||null,grade=submission?gradesBySubmission[submission.id]||null:null;return{...x,subject:subjectMap[x.subject_id]||null,status:grade?"Graded":submission?"Submitted":"Pending",submission,grade};});
    const teacherById=profileMap;
    const questionList=questions.map(x=>({...x,status:x.status||"open",subject:subjectMap[x.subject_id]||null,teacher:teacherById[x.answered_by]||null,teacher_replies:replyRows.filter(r=>r.question_id===x.id)}));
    const profile=c.publicProfile(user.profile,{age,tier:c.ageTier(age),school:sp?.school_name||"",guardian:sp?.guardian_name||"",guardianContact:sp?.guardian_phone||"",bio:sp?.bio||"",interests:sp?.interests||""});
    return c.send(res,200,{profile,subjects:subs.map(x=>({subject:subjectMap[x.subject_id]||null,subject_id:x.subject_id})),teacherAssignments,classes,lessons:lessonList,lessonProgress:progress,assignments,submissions:submissionRows,grades:gradeRows,questions:questionList,notifications:notifications.map(x=>({...x,read_at:x.is_read?x.created_at:null}))});
  } catch(e) { return c.fail(res,e.status||500,e.message||"Could not load student data."); }
};