const c=require("../_lib/core");
const inList=ids=>"in.("+ids.join(",")+")";
module.exports=async function(req,res){
  try {
    if(!c.method(req,"GET")) return;
    const user=await c.requireUser(req,res,["Operations"]); if(!user)return;
    const [tps,assignments,subjects,applications,walletTransactions,wallets]=await Promise.all([
      c.select("teacher_profiles","select=*"),
      c.select("assignments","select=*&order=assigned_at.desc"),
      c.select("subjects","select=*"),
      c.select("teacher_applications","select=*&order=created_at.desc"),
      c.select("teacher_wallet_transactions","select=*&order=created_at.desc&limit=300"),
      c.select("teacher_wallets","select=*"),
      c.select("teacher_wallets","select=*")
    ]);
    const teacherIds=tps.map(x=>x.user_id), studentIds=[...new Set(assignments.map(x=>x.student_id))];
    const [profiles,capacityRows,studentProfiles]=await Promise.all([
      teacherIds.length?c.select("profiles","id="+inList([...new Set([...teacherIds,...assignments.map(x=>x.teacher_id).filter(Boolean),...studentIds])])+"&select=id,full_name,email"):[],
      teacherIds.length?c.select("teacher_subject_capacity","teacher_id="+inList(teacherIds)+"&select=*"):[],
      studentIds.length?c.select("student_profiles","user_id="+inList(studentIds)+"&select=*"):[]
    ]);
    const profileMap=Object.fromEntries(profiles.map(x=>[x.id,x]));
    const subjectMap=Object.fromEntries(subjects.map(x=>[x.id,{...x,subject_name:x.name}]));
    const studentSpMap=Object.fromEntries(studentProfiles.map(x=>[x.user_id,x]));
    const teacherMap=Object.fromEntries(tps.map(tp=>{const p=profileMap[tp.user_id]||{};const subjectsForTeacher=capacityRows.filter(r=>r.teacher_id===tp.user_id).map(r=>({subject:subjectMap[r.subject_id]||null,availability:r.availability,student_capacity:r.student_capacity}));return[tp.user_id,{id:tp.user_id,full_name:p.full_name||"Teacher",email:p.email,bio:tp.bio||"",maximum_student_capacity:Number(tp.student_capacity||30),account_status:tp.status,availability_status:tp.availability_status||"available",created_at:tp.created_at,teacher_subjects:subjectsForTeacher}];}));
    const assignmentList=assignments.map(a=>{const sp=studentSpMap[a.student_id]||{},studentProfile=profileMap[a.student_id]||{},teacher=teacherMap[a.teacher_id]||null;return{...a,assignment_status:a.assignment_status|| (a.teacher_id?"assigned":"pending_assignment"),student:{...studentProfile,age_tier:sp.age_at_registration?c.ageTier(Number(sp.age_at_registration)):""},subject:subjectMap[a.subject_id]||null,teacher:teacher?{id:teacher.id,full_name:teacher.full_name}:null};});
    const walletLedger=walletTransactions.map(row=>({...row,teacher:teacherMap[row.teacher_id]?{id:row.teacher_id,full_name:teacherMap[row.teacher_id].full_name}:null}));
    return c.send(res,200,{teachers:Object.values(teacherMap),assignments:assignmentList,applications,walletTransactions:walletLedger,teacherWallets,wallets});
  } catch(e) { return c.fail(res,e.status||500,e.message||"Could not load operations data."); }
};