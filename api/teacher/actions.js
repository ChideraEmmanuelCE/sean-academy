const c=require("../_lib/core");
module.exports=async function(req,res){
  try {
    if(!c.method(req,"POST")) return;
    const user=await c.requireUser(req,res,["Teacher"]); if(!user)return;
    const b=await c.body(req),action=c.clean(b.action,80);
    const tp=await c.one("teacher_profiles","user_id=eq."+user.id+"&select=*");
    if(!tp)return c.fail(res,403,"Teacher profile not found.");
    if(tp.status!=="approved"&&!["read-notification"].includes(action))return c.fail(res,403,"Your teacher account must be approved before using classroom tools.");
    const ownClass=async id=>c.one("classes","id=eq."+id+"&teacher_id=eq."+user.id+"&select=*");
    if(action==="read-notification"){
      const row=await c.one("notifications","id=eq."+b.notificationId+"&user_id=eq."+user.id+"&select=id");
      if(!row)return c.fail(res,404,"Notification not found.");
      await c.update("notifications","id=eq."+row.id,{is_read:true});return c.send(res,200,{ok:true});
    }
    if(action==="update-availability"){
      const value=b.availability;if(!["available","unavailable"].includes(value))return c.fail(res,400,"Invalid availability.");
      await c.update("teacher_profiles","user_id=eq."+user.id,{availability_status:value});
      await c.update("teacher_subject_capacity","teacher_id=eq."+user.id,{availability:value});
      return c.send(res,200,{ok:true});
    }
    if(action==="update-capacity"){
      const capacity=Number(b.capacity);if(!Number.isInteger(capacity)||capacity<1||capacity>500)return c.fail(res,400,"Capacity must be between 1 and 500.");
      await c.update("teacher_profiles","user_id=eq."+user.id,{student_capacity:capacity});
      return c.send(res,200,{ok:true});
    }
    if(action==="update-subject-capacity"){
      const capacity=Number(b.capacity),subjectId=c.clean(b.subjectId,80);
      if(!Number.isInteger(capacity)||capacity<1||capacity>500)return c.fail(res,400,"Subject capacity must be between 1 and 500.");
      const row=await c.one("teacher_subject_capacity","teacher_id=eq."+user.id+"&subject_id=eq."+subjectId+"&select=id");
      if(!row)return c.fail(res,404,"That subject is not in your teaching profile.");
      await c.update("teacher_subject_capacity","id=eq."+row.id,{student_capacity:capacity});
      return c.send(res,200,{ok:true});
    }
    if(action==="create-class"){
      const subjectId=c.clean(b.subjectId,80),subject=await c.one("subjects","id=eq."+subjectId+"&select=*");
      if(!subject||!(tp.subjects||[]).includes(subject.name))return c.fail(res,403,"You are not approved to teach this subject.");
      if(!["Junior","Intermediate","Senior"].includes(b.ageTier)||!["online","offline","hybrid"].includes(b.deliveryFormat))return c.fail(res,400,"Choose a valid age tier and delivery format.");
      const schedule=new Date(b.scheduleAt);if(!Number.isFinite(schedule.getTime()))return c.fail(res,400,"Choose a valid class schedule.");
      const rows=await c.insert("classes",{teacher_id:user.id,subject_id:subjectId,title:c.clean(b.title,160),age_tier:b.ageTier,delivery_format:b.deliveryFormat,schedule_at:schedule.toISOString(),description:c.clean(b.description,4000),status:"draft"});
      return c.send(res,201,{ok:true,id:rows[0]?.id});
    }
    if(action==="set-class-status"){
      const row=await ownClass(b.classId);if(!row)return c.fail(res,404,"Class not found.");
      if(!["published","archived"].includes(b.status))return c.fail(res,400,"Invalid class status.");
      await c.update("classes","id=eq."+row.id,{status:b.status,updated_at:new Date().toISOString()});
      if(b.status==="published"){
        const [assignments,studentProfiles]=await Promise.all([
          c.select("assignments","teacher_id=eq."+user.id+"&subject_id=eq."+row.subject_id+"&status=eq.active&select=*"),
          c.select("student_profiles","select=user_id,age_at_registration")
        ]);
        const ages=Object.fromEntries(studentProfiles.map(x=>[x.user_id,Number(x.age_at_registration||16)]));
        const range=row.age_tier==="Junior"?[5,8]:row.age_tier==="Intermediate"?[9,12]:[13,16];
        for(const a of assignments)if(ages[a.student_id]>=range[0]&&ages[a.student_id]<=range[1])await c.upsert("class_enrollments",{class_id:row.id,student_id:a.student_id,assignment_id:a.id},"class_id,student_id");
      }
      return c.send(res,200,{ok:true});
    }
    if(action==="create-lesson"){
      const cls=await ownClass(b.classId);if(!cls)return c.fail(res,404,"Class not found.");
      const quiz=b.quiz||{},options=Array.isArray(quiz.options)?quiz.options.map(x=>c.clean(x,500)).filter(Boolean):[];
      if(!c.clean(b.title,160)||!c.clean(b.topic,200)||options.length<2||options.length>8||!Number.isInteger(Number(quiz.answer))||Number(quiz.answer)<0||Number(quiz.answer)>=options.length)return c.fail(res,400,"Complete the lesson title, topic and valid quick-check question.");
      if(b.videoUrl){try{const u=new URL(b.videoUrl);if(!["youtube.com","www.youtube.com","youtu.be","m.youtube.com"].includes(u.hostname))throw new Error();}catch{return c.fail(res,400,"Use a valid YouTube video URL.");}}
      const age=cls.age_tier==="Junior"?[5,8]:cls.age_tier==="Intermediate"?[9,12]:[13,16];
      const publish=Boolean(b.publish);
      const rows=await c.insert("lessons",{class_id:cls.id,subject_id:cls.subject_id,created_by:user.id,title:c.clean(b.title,160),topic:c.clean(b.topic,200),description:c.clean(b.description,4000),video_url:b.videoUrl||null,takeaways:Array.isArray(b.takeaways)?b.takeaways.map(x=>c.clean(x,300)).slice(0,20):[],quiz:{question:c.clean(quiz.question,1000),options,answer:Number(quiz.answer),explanation:c.clean(quiz.explanation,1500)},age_min:age[0],age_max:age[1],is_published:publish,status:publish?"published":"draft"});
      return c.send(res,201,{ok:true,id:rows[0]?.id});
    }
    if(action==="set-lesson-status"){
      const lesson=await c.one("lessons","id=eq."+b.lessonId+"&created_by=eq."+user.id+"&select=id");
      if(!lesson)return c.fail(res,404,"Lesson not found.");
      await c.update("lessons","id=eq."+lesson.id,{is_published:true,status:"published"});
      return c.send(res,200,{ok:true});
    }
    if(action==="create-assignment"){
      const cls=await ownClass(b.classId);if(!cls)return c.fail(res,404,"Class not found.");
      const due=new Date(b.dueAt),score=Number(b.maximumScore);
      if(!c.clean(b.title,160)||!Number.isFinite(due.getTime())||!Number.isFinite(score)||score<1||score>10000)return c.fail(res,400,"Enter a valid assignment title, due date and maximum score.");
      const rows=await c.insert("class_assignments",{class_id:cls.id,teacher_id:user.id,subject_id:cls.subject_id,title:c.clean(b.title,160),instructions:c.clean(b.instructions,10000),due_at:due.toISOString(),maximum_score:score,status:b.publish?"published":"draft"});
      if(b.publish){const members=await c.select("class_enrollments","class_id=eq."+cls.id+"&select=student_id");for(const m of members)await c.notify(m.student_id,"New assignment",c.clean(b.title,160),"assignment");}
      return c.send(res,201,{ok:true,id:rows[0]?.id});
    }
    if(action==="set-assignment-status"){
      const assignment=await c.one("class_assignments","id=eq."+b.assignmentId+"&teacher_id=eq."+user.id+"&select=*");
      if(!assignment)return c.fail(res,404,"Assignment not found.");
      if(!["published","archived"].includes(b.status))return c.fail(res,400,"Invalid assignment status.");
      await c.update("class_assignments","id=eq."+assignment.id,{status:b.status});
      return c.send(res,200,{ok:true});
    }
    if(action==="record-attendance"){
      const cls=await ownClass(b.classId);if(!cls)return c.fail(res,404,"Class not found.");
      if(!["present","absent","late"].includes(b.status))return c.fail(res,400,"Invalid attendance status.");
      const member=await c.one("class_enrollments","class_id=eq."+cls.id+"&student_id=eq."+b.studentId+"&select=id");
      if(!member)return c.fail(res,403,"That student is not enrolled in this class.");
      const clientId=c.clean(b.clientOperationId,80);
      if(clientId){const existing=await c.one("attendance","client_operation_id=eq."+clientId+"&select=id");if(existing)return c.send(res,200,{saved:true,duplicate:true});}
      await c.insert("attendance",{assignment_id:member.assignment_id,lesson_id:null,class_id:cls.id,student_id:b.studentId,teacher_id:user.id,status:b.status,client_operation_id:clientId||null});
      return c.send(res,200,{saved:true});
    }
    if(action==="save-lesson-note"){
      const cls=await ownClass(b.classId);if(!cls)return c.fail(res,404,"Class not found.");
      const notes=c.clean(b.notes,10000);if(!notes)return c.fail(res,400,"Enter lesson notes.");
      const clientId=c.clean(b.clientOperationId,80);
      if(clientId){const existing=await c.one("lesson_notes","client_operation_id=eq."+clientId+"&select=id");if(existing)return c.send(res,200,{saved:true,duplicate:true});}
      await c.insert("lesson_notes",{class_id:cls.id,teacher_id:user.id,notes,client_operation_id:clientId||null});
      return c.send(res,200,{saved:true});
    }
    if(action==="grade-submission"){
      const submission=await c.one("assignment_submissions","id=eq."+b.submissionId+"&select=*");
      if(!submission)return c.fail(res,404,"Submission not found.");
      const assignment=await c.one("class_assignments","id=eq."+submission.assignment_id+"&teacher_id=eq."+user.id+"&select=*");
      if(!assignment)return c.fail(res,403,"You cannot grade this submission.");
      const score=Number(b.score);if(!Number.isFinite(score)||score<0||score>Number(assignment.maximum_score))return c.fail(res,400,"Score is outside the assignment range.");
      await c.upsert("grades",{submission_id:submission.id,student_id:submission.student_id,teacher_id:user.id,score,maximum_score:assignment.maximum_score,feedback:c.clean(b.feedback,4000),published_at:new Date().toISOString()},"submission_id");
      await c.update("assignment_submissions","id=eq."+submission.id,{status:"graded"});
      await c.notify(submission.student_id,"Assignment graded","Your teacher has published a grade for "+assignment.title+".","grade");
      return c.send(res,200,{ok:true});
    }
    if(action==="reply-question"){
      const question=await c.one("questions","id=eq."+b.questionId+"&select=*");
      if(!question)return c.fail(res,404,"Question not found.");
      const assigned=await c.one("assignments","student_id=eq."+question.student_id+"&teacher_id=eq."+user.id+"&subject_id=eq."+question.subject_id+"&status=eq.active&select=id");
      if(!assigned)return c.fail(res,403,"You are not assigned to this student's subject.");
      const reply=c.clean(b.reply,4000);if(!reply)return c.fail(res,400,"Enter a reply.");
      await c.insert("teacher_replies",{question_id:question.id,teacher_id:user.id,reply});
      await c.update("questions","id=eq."+question.id,{answer:reply,answered_by:user.id,answered_at:new Date().toISOString()});
      await c.notify(question.student_id,"Your teacher replied",reply.slice(0,180),"question");
      return c.send(res,200,{ok:true});
    }
    if(action==="resolve-question"){
      const question=await c.one("questions","id=eq."+b.questionId+"&select=*");
      if(!question)return c.fail(res,404,"Question not found.");
      const assigned=await c.one("assignments","student_id=eq."+question.student_id+"&teacher_id=eq."+user.id+"&subject_id=eq."+question.subject_id+"&status=eq.active&select=id");
      if(!assigned)return c.fail(res,403,"You are not assigned to this student's subject.");
      await c.update("questions","id=eq."+question.id,{status:"resolved",resolved_at:new Date().toISOString()});
      return c.send(res,200,{ok:true});
    }
    return c.fail(res,400,"Unsupported teacher action.");
  } catch(e) { return c.fail(res,e.status||500,e.message||"Teacher action failed."); }
};