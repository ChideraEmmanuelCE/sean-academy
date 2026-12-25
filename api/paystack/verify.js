const c=require("../_lib/core");
module.exports=async function(req,res){
  try {
    if(!c.method(req,"POST")) return;
    const b=await c.body(req), reference=c.clean(b.reference,120), secret=process.env.PAYSTACK_SECRET_KEY;
    if(!reference) return c.fail(res,400,"A Paystack transaction reference is required.");
    if(!secret||!secret.startsWith("sk_test_")) return c.fail(res,503,"Paystack test mode is not configured.");
    const payment=await c.one("payments","reference=eq."+encodeURIComponent(reference)+"&select=*");
    if(!payment) return c.fail(res,404,"This payment reference is not linked to a school enrollment.");
    if(payment.status==="success") return c.send(res,200,{ok:true,alreadyVerified:true});
    const verify=await c.request("https://api.paystack.co/transaction/verify/"+encodeURIComponent(reference),{headers:{Authorization:"Bearer "+secret}});
    const tx=verify?.data;
    const profile=await c.one("profiles","id=eq."+payment.student_id+"&select=email");
    if(!verify?.status||tx?.status!=="success"||Number(tx.amount)!==c.FEE_KOBO||tx.currency!=="NGN"||String(tx.customer?.email||"").toLowerCase()!==String(profile?.email||"").toLowerCase()||String(tx.metadata?.enrolment_id||"")!==payment.enrolment_id)
      return c.fail(res,402,"Paystack could not verify the exact ₦5,000 NGN enrollment payment.");
    const enrolment=await c.one("enrolments","id=eq."+payment.enrolment_id+"&select=*");
    if(!enrolment||enrolment.student_id!==payment.student_id||Number(enrolment.amount_kobo)!==c.FEE_KOBO||enrolment.currency!=="NGN")
      return c.fail(res,409,"The enrollment record does not match this payment.");
    await c.update("payments","id=eq."+payment.id,{status:"success",provider_transaction_id:String(tx.id),paid_at:tx.paid_at||new Date().toISOString(),raw_response:tx});
    await c.update("enrolments","id=eq."+enrolment.id,{status:"active",activated_at:new Date().toISOString()});
    await c.update("profiles","id=eq."+payment.student_id,{is_active:true});
    const subjects=await c.select("student_subjects","student_id=eq."+payment.student_id+"&select=subject_id");
    for(const row of subjects){
      const existing=await c.one("assignments","student_id=eq."+payment.student_id+"&subject_id=eq."+row.subject_id+"&status=eq.active&select=id");
      if(!existing) await c.insert("assignments",{student_id:payment.student_id,teacher_id:null,subject_id:row.subject_id,status:"active",assignment_status:"pending_assignment",assignment_reason:"Awaiting an approved teacher with available capacity."});
    }
    await c.assignPending(payment.student_id);
    await c.notify(payment.student_id,"Enrollment confirmed","Your ₦5,000 payment has been verified. Your student account is now active.","payment");
    return c.send(res,200,{ok:true});
  } catch(e) { return c.fail(res,e.status||500,e.message||"Payment verification failed."); }
};