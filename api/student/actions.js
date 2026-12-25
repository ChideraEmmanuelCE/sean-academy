const c=require("../_lib/core");
module.exports=async function(req,res){
  try {
    if(!c.method(req,"POST")) return;
    const user=await c.requireUser(req,res,["Student"]); if(!user)return;
    const b=await c.body(req),action=c.clean(b.action,60);
    if(action==="read-notification"){
      const row=await c.one("notifications","id=eq."+b.notificationId+"&user_id=eq."+user.id+"&select=id");
      if(!row)return c.fail(res,404,"Notification not found.");
      await c.update("notifications","id=eq."+row.id,{is_read:true});return c.send(res,200,{ok:true});
    }
    if(action==="ask-question"){
      const subjectId=c.clean(b.subjectId,80),question=c.clean(b.question,4000);
      if(!question||!subjectId)return c.fail(res,400,"Choose a subject and enter your question.");
      const assignment=await c.one("assignments","student_id=eq."+user.id+"&subject_id=eq."+subjectId+"&status=eq.active&select=*");
      if(!assignment||!assignment.teacher_id)return c.fail(res,403,"A teacher must be assigned to this subject before you can send a question.");
      const lessonId=b.lessonId||null;
      if(lessonId){const lesson=await c.one("lessons","id=eq."+lessonId+"&subject_id=eq."+subjectId+"&is_published=eq.true&select=id");if(!lesson)return c.fail(res,400,"The selected lesson is not available for this subject.");}
      const rows=await c.insert("questions",{student_id:user.id,subject_id:subjectId,lesson_id:lessonId,topic:c.clean(b.topic,200),question,status:"open"});
      await c.notify(assignment.teacher_id,"New student question",question.slice(0,180),"question");
      return c.send(res,201,{ok:true,id:rows[0]?.id});
    }
    if(action==="lesson-attempt"){
      const lesson=await c.one("lessons","id=eq."+b.lessonId+"&is_published=eq.true&select=*");
      if(!lesson)return c.fail(res,404,"Lesson not found.");
      const enrolled=await c.one("student_subjects","student_id=eq."+user.id+"&subject_id=eq."+lesson.subject_id+"&select=id");
      if(!enrolled)return c.fail(res,403,"This lesson is outside your enrolled subjects.");
      const quiz=lesson.quiz||{},answer=Number(quiz.answer),correct=Number(b.answerIndex)===answer,options=Array.isArray(quiz.options)?quiz.options:[];
      if(!Number.isInteger(Number(b.answerIndex))||Number(b.answerIndex)<0||Number(b.answerIndex)>=options.length)return c.fail(res,400,"Choose a valid answer.");
      if(correct)await c.upsert("lesson_progress",{student_id:user.id,lesson_id:lesson.id,status:"completed",completed_at:new Date().toISOString(),updated_at:new Date().toISOString()},"student_id,lesson_id");
      else await c.upsert("lesson_progress",{student_id:user.id,lesson_id:lesson.id,status:"in_progress"},"student_id,lesson_id");
      return c.send(res,200,{result:{correct,explanation:correct?c.clean(quiz.explanation,1500):"",status:correct?"completed":"in_progress"}});
    }
    if(action==="submit-assignment"){
      const assignment=await c.one("class_assignments","id=eq."+b.assignmentId+"&status=eq.published&select=*");
      if(!assignment)return c.fail(res,404,"Assignment not found or not published.");
      const enrollment=await c.one("class_enrollments","class_id=eq."+assignment.class_id+"&student_id=eq."+user.id+"&select=id");
      if(!enrollment)return c.fail(res,403,"You are not enrolled in this assignment's class.");
      const content=c.clean(b.content,10000),attachment=c.clean(b.attachmentUrl,2000);
      if(!content)return c.fail(res,400,"A written answer is required.");
      if(attachment){try{const u=new URL(attachment);if(!["https:","http:"].includes(u.protocol))throw new Error();}catch{return c.fail(res,400,"Enter a valid supporting resource URL.");}}
      const existing=await c.one("assignment_submissions","assignment_id=eq."+assignment.id+"&student_id=eq."+user.id+"&select=*");
      if(existing&&existing.status==="graded")return c.fail(res,409,"This assignment has already been graded and cannot be changed.");
      await c.upsert("assignment_submissions",{assignment_id:assignment.id,student_id:user.id,submission_content:content,attachment_url:attachment||null,status:"submitted",submitted_at:new Date().toISOString(),updated_at:new Date().toISOString()},"assignment_id,student_id");
      await c.notify(assignment.teacher_id,"Assignment submitted","A student has submitted work for "+assignment.title+".","assignment");
      return c.send(res,200,{ok:true});
    }
    return c.fail(res,400,"Unsupported student action.");
  } catch(e) { return c.fail(res,e.status||500,e.message||"Student action failed."); }
};