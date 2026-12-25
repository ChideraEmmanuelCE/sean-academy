const c=require("../_lib/core");
module.exports=async function(req,res){
  try{
    if(!c.method(req,"GET"))return;
    const checks={supabase:false,paystackTestMode:Boolean(process.env.PAYSTACK_SECRET_KEY&&process.env.PAYSTACK_SECRET_KEY.startsWith("sk_test_"))};
    try{await c.select("subjects","select=id&limit=1");checks.supabase=true;}catch(e){checks.supabase=false;}
    const ok=checks.supabase&&checks.paystackTestMode;
    return c.send(res,ok?200:503,{ok,service:"Sean Online School",mode:"backend",checks,message:ok?"Supabase and Paystack test configuration are available.":"One or more backend services are not configured or reachable."});
  }catch(e){return c.fail(res,503,"Backend health check failed.");}
};