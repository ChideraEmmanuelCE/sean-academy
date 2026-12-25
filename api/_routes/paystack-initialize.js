const c=require("../_lib/core");
module.exports=async function(req,res){
  try {
    if(!c.method(req,"POST")) return;
    const b=await c.body(req);
    const name=c.clean(b.name,120), email=c.clean(b.email,254).toLowerCase();
    const password=String(b.password||""), age=Number(b.age);
    const subjects=Array.isArray(b.subjects)?[...new Set(b.subjects.map(x=>c.clean(x,80)))]:[];
    const key=c.clean(b.idempotencyKey,100);
    if(!name||!c.validEmail(email)||password.length<8||password.length>72) return c.fail(res,400,"Enter valid registration details and a password of 8–72 characters.");
    if(!Number.isInteger(age)||age<5||age>16) return c.fail(res,400,"Student age must be between 5 and 16.");
    if(age<=12&&(!c.clean(b.guardian,120)||!c.clean(b.guardianContact,160))) return c.fail(res,400,"Guardian name and contact are required for ages 5–12.");
    if(!subjects.length||!key) return c.fail(res,400,"Choose at least one subject and restart registration if the page has expired.");
    const secret=process.env.PAYSTACK_SECRET_KEY;
    if(!secret||!secret.startsWith("sk_test_")) return c.fail(res,503,"Paystack test mode is not configured. Add the test secret key in Vercel.");
    const subjectRows=await c.select("subjects","select=id,name&is_active=eq.true");
    const chosen=subjectRows.filter(s=>subjects.includes(s.name));
    if(chosen.length!==subjects.length) return c.fail(res,400,"One or more selected subjects are unavailable.");
    let enrolment=await c.one("enrolments","idempotency_key=eq."+encodeURIComponent(key)+"&select=*");
    let userId=enrolment?.student_id;
    if(!userId){
      let created;
      try { created=await c.authRequest("admin/users",{method:"POST",body:JSON.stringify({email,password,email_confirm:true,user_metadata:{full_name:name,role:"student"}})}); }
      catch(e) { return c.fail(res,409,"An account with this email already exists. Sign in instead, or use another email."); }
      userId=created.id||created.user?.id;
      if(!userId) return c.fail(res,502,"Supabase did not return a student account.");
      await c.update("profiles","id=eq."+userId,{full_name:name,email,role:"student",is_active:false});
      await c.upsert("student_profiles",{user_id:userId,age_at_registration:age,guardian_name:c.clean(b.guardian,120),guardian_phone:c.clean(b.guardianContact,160),school_name:c.clean(b.school,160)},"user_id");
      for(const subject of chosen) await c.upsert("student_subjects",{student_id:userId,subject_id:subject.id},"student_id,subject_id");
      const createdEnrolments=await c.insert("enrolments",{student_id:userId,status:"pending_payment",amount_kobo:c.FEE_KOBO,currency:"NGN",idempotency_key:key});
      enrolment=createdEnrolments[0];
    } else if(enrolment.status==="active") return c.fail(res,409,"This enrollment is already active. Sign in to continue.");
    const pay=await c.request("https://api.paystack.co/transaction/initialize",{method:"POST",headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json"},body:JSON.stringify({email,amount:c.FEE_KOBO,currency:"NGN",callback_url:c.appOrigin(req)+"/?payment_callback=1",metadata:{student_id:userId,enrolment_id:enrolment.id,subject_ids:chosen.map(s=>s.id),idempotency_key:key}})});
    if(!pay?.status||!pay.data?.authorization_url||!pay.data?.reference) return c.fail(res,502,"Paystack did not return a secure checkout link.");
    await c.insert("payments",{enrolment_id:enrolment.id,student_id:userId,provider:"paystack",reference:pay.data.reference,amount_kobo:c.FEE_KOBO,currency:"NGN",status:"initialized"});
    return c.send(res,200,{authorizationUrl:pay.data.authorization_url,reference:pay.data.reference});
  } catch(e) { return c.fail(res,e.status||500,e.message||"Could not initialize payment."); }
};