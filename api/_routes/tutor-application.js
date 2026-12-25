const c=require("../_lib/core");

module.exports=async function(req,res){
  try{
    if(!c.method(req,"POST"))return;
    const b=await c.body(req);
    if(c.clean(b.website,200))return c.send(res,200,{ok:true});
    const full_name=c.clean(b.full_name,120);
    const email=c.clean(b.email,254).toLowerCase();
    const phone=c.clean(b.phone,40);
    const location=c.clean(b.location,160);
    const qualifications=c.clean(b.qualifications,3000);
    const experience_years=Number(b.experience_years);
    const subjects=Array.isArray(b.subjects)?[...new Set(b.subjects.map(x=>c.clean(x,80)).filter(Boolean))]:[];
    const age_groups=Array.isArray(b.age_groups)?[...new Set(b.age_groups.map(x=>c.clean(x,40)).filter(Boolean))]:[];
    const teaching_formats=Array.isArray(b.teaching_formats)?[...new Set(b.teaching_formats.map(x=>c.clean(x,60)).filter(Boolean))]:[];
    const teaching_approach=c.clean(b.teaching_approach,3000);
    const availability=c.clean(b.availability,500);
    const portfolio_url=c.clean(b.portfolio_url,500);
    const monthly_salary_expectation=Number(b.monthly_salary_expectation);
    const pay_frequency=b.pay_frequency==="weekly"?"weekly":"monthly";
    if(!full_name||!c.validEmail(email)||phone.length<7||!location||qualifications.length<2)
      return c.fail(res,400,"Complete your contact details and qualifications.");
    if(!Number.isFinite(experience_years)||experience_years<0||experience_years>60)
      return c.fail(res,400,"Enter a valid number of years of teaching experience.");
    if(!subjects.length||subjects.length>2||subjects.some(subject=>!["Mathematics","English Language"].includes(subject))||!age_groups.length||age_groups.some(x=>!["Ages 5–8","Ages 9–12","Ages 13–16"].includes(x)))
      return c.fail(res,400,"Choose the subjects and age groups you can teach.");
    if(!teaching_formats.length||teaching_formats.some(x=>!["Live one-to-one lessons","Small-group lessons","Recorded lessons","Assignments and feedback"].includes(x)))
      return c.fail(res,400,"Choose at least one teaching format.");
    if(teaching_approach.length<20||availability.length<2)
      return c.fail(res,400,"Tell us about your teaching approach and availability.");
    if(!Number.isInteger(monthly_salary_expectation)||monthly_salary_expectation<10000||monthly_salary_expectation>120000)
      return c.fail(res,400,"Choose a valid salary expectation.");
    if(portfolio_url){try{const u=new URL(portfolio_url);if(!["http:","https:"].includes(u.protocol))throw new Error();}catch{return c.fail(res,400,"Enter a valid portfolio or profile link.");}}
    await c.insert("teacher_applications",{
      full_name,email,phone,location,qualifications,experience_years,subjects,age_groups,teaching_formats,
      teaching_approach,availability,portfolio_url:portfolio_url||null,monthly_salary_expectation,pay_frequency
    });
    return c.send(res,201,{ok:true,message:"Your application has been received. The school team will review your details and contact you by email or phone."});
  }catch(e){
    return c.fail(res,e.status||500,"We could not submit your application right now. Please try again in a moment.");
  }
};
