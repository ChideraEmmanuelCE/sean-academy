const c=require("../_lib/core");
module.exports=async function(req,res){
  const action=String(req.query?.action||req.url.split("?")[0].split("/").pop()||"");
  try{
    if(action==="login"){
      if(!c.method(req,"POST"))return;
      const b=await c.body(req),email=c.clean(b.email,254).toLowerCase(),password=String(b.password||"");
      if(!c.validEmail(email)||!password)return c.fail(res,400,"Enter a valid email and password.");
      const result=await c.authRequest("token?grant_type=password",{method:"POST",body:JSON.stringify({email,password})},true);
      const profile=await c.one("profiles","id=eq."+result.user.id+"&select=*");
      if(!profile||!profile.is_active)return c.fail(res,403,"Your account is not active. Student access begins after payment is verified.");
      c.writeSession(res,{access_token:result.access_token,refresh_token:result.refresh_token,expires_at:Date.now()+Number(result.expires_in||3600)*1000});
      return c.send(res,200,{role:profile.role==="operations"?"Operations":profile.role==="teacher"?"Teacher":"Student",profile:c.publicProfile(profile)});
    }
    if(action==="logout"){
      if(!c.method(req,"POST"))return;c.clearSession(res);return c.send(res,200,{ok:true});
    }
    if(action==="session"){
      if(!c.method(req,"GET"))return;
      const auth=await c.getUser(req,res);if(!auth)return c.fail(res,401,"No active session.");
      const profile=await c.one("profiles","id=eq."+auth.user.id+"&select=*");
      if(!profile||!profile.is_active)return c.fail(res,403,"This account is not active.");
      return c.send(res,200,{role:profile.role==="operations"?"Operations":profile.role==="teacher"?"Teacher":"Student",profile:c.publicProfile(profile)});
    }
    if(action==="profile"){
      if(!c.method(req,"POST"))return;
      const user=await c.requireUser(req,res,["Student"]);if(!user)return;
      const b=await c.body(req),age=Number(b.age),guardian=c.clean(b.guardian,120),contact=c.clean(b.guardianContact,160);
      if(!Number.isInteger(age)||age<5||age>16)return c.fail(res,400,"Age must be between 5 and 16.");
      if(age<=12&&(!guardian||!contact))return c.fail(res,400,"Guardian name and contact are required for ages 5–12.");
      await c.update("profiles","id=eq."+user.id,{full_name:c.clean(b.name,120)});
      await c.update("student_profiles","user_id=eq."+user.id,{age_at_registration:age,school_name:c.clean(b.school,160),guardian_name:guardian,guardian_phone:contact,bio:c.clean(b.bio,1000),interests:c.clean(b.interests,300)});
      return c.send(res,200,{ok:true});
    }
    return c.fail(res,404,"Unknown authentication action.");
  }catch(e){return c.fail(res,e.status===400&&action==="login"?401:(e.status||500),e.status===400&&action==="login"?"Email or password is incorrect.":e.message||"Authentication request failed.");}
};