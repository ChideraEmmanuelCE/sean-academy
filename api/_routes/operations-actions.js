const c=require("../_lib/core");
module.exports=async function(req,res){
  try {
    if(!c.method(req,"POST")) return;
    const user=await c.requireUser(req,res,["Operations"]);if(!user)return;
    const b=await c.body(req),action=c.clean(b.action,80);
    if(action==="approve-teacher"){
      const tp=await c.one("teacher_profiles","user_id=eq."+b.teacherId+"&select=*");
      if(!tp)return c.fail(res,404,"Teacher not found.");
      await c.update("teacher_profiles","user_id=eq."+tp.user_id,{status:"approved",reviewed_at:new Date().toISOString(),reviewed_by:user.id});
      await c.notify(tp.user_id,"Teacher profile approved","Your teacher profile has been approved. You can now access classroom tools.","account");
      const pending=await c.select("assignments","assignment_status=eq.pending_assignment&select=student_id");
      for(const row of [...new Set(pending.map(x=>x.student_id))])await c.assignPending(row);
      await c.insert("operations_audit_log",{actor_id:user.id,action:"approve-teacher",target_type:"teacher",target_id:tp.user_id,reason:"Approved by school operations"});
      return c.send(res,200,{ok:true});
    }
    if(action==="suspend-teacher"){
      const tp=await c.one("teacher_profiles","user_id=eq."+b.teacherId+"&select=*");
      if(!tp)return c.fail(res,404,"Teacher not found.");
      await c.update("teacher_profiles","user_id=eq."+tp.user_id,{status:"suspended",reviewed_at:new Date().toISOString(),reviewed_by:user.id});
      const active=await c.select("assignments","teacher_id=eq."+tp.user_id+"&status=eq.active&select=*");
      for(const row of active)await c.update("assignments","id=eq."+row.id,{teacher_id:null,assignment_status:"pending_assignment",assignment_reason:"Previous teacher account was suspended; reassignment is pending."});
      const students=[...new Set(active.map(x=>x.student_id))];for(const id of students)await c.assignPending(id);
      await c.notify(tp.user_id,"Teacher account suspended","Your teacher portal access has been suspended. Contact school operations for details.","account");
      await c.insert("operations_audit_log",{actor_id:user.id,action:"suspend-teacher",target_type:"teacher",target_id:tp.user_id,reason:"Suspended by school operations"});
      return c.send(res,200,{ok:true});
    }
    if(action==="reassign-teacher"){
      const assignment=await c.one("assignments","id=eq."+b.assignmentId+"&select=*");
      if(!assignment)return c.fail(res,404,"Student subject assignment not found.");
      const tp=await c.one("teacher_profiles","user_id=eq."+b.teacherId+"&select=*");
      const subject=await c.one("subjects","id=eq."+assignment.subject_id+"&select=*");
      if(!tp||tp.status!=="approved"||tp.availability_status!=="available"||!(tp.subjects||[]).includes(subject?.name))return c.fail(res,400,"Choose an approved, available teacher qualified for this subject.");
      const active=await c.select("assignments","teacher_id=eq."+tp.user_id+"&status=eq.active&select=id");
      if(active.length>=Number(tp.student_capacity))return c.fail(res,409,"This teacher has reached their student capacity.");
      const reason=c.clean(b.reason,500)||"Manual reassignment by school operations";
      await c.update("assignments","id=eq."+assignment.id,{teacher_id:tp.user_id,assignment_status:assignment.teacher_id?"reassigned":"assigned",assignment_reason:reason,assigned_by:user.id});
      await c.notify(tp.user_id,"New student assigned","A student has been assigned to your "+subject.name+" class.","assignment");
      await c.notify(assignment.student_id,"Teacher assignment updated","Your "+subject.name+" teacher has been updated.","assignment");
      await c.insert("operations_audit_log",{actor_id:user.id,action:"reassign-teacher",target_type:"student_subject_assignment",target_id:assignment.id,reason});
      return c.send(res,200,{ok:true});
    }
    return c.fail(res,400,"Unsupported operations action.");
  } catch(e) { return c.fail(res,e.status||500,e.message||"Operations action failed."); }
};