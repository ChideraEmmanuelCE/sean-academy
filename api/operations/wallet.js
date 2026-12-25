const c=require("../_lib/core");
const crypto=require("crypto");
module.exports=async function(req,res){
  try{
    if(!c.method(req,"POST"))return;
    const user=await c.requireUser(req,res,["Operations"]);if(!user)return;
    const b=await c.body(req);
    const teacherId=c.clean(b.teacherId,80);
    const amount=Number(b.amountNaira);
    const description=c.clean(b.description,240);
    if(!teacherId||!Number.isSafeInteger(amount)||amount<1||amount>1000000)
      return c.fail(res,400,"Enter a valid demo payout amount between ₦1 and ₦1,000,000.");
    const teacher=await c.one("teacher_profiles","user_id=eq."+teacherId+"&select=user_id,status");
    if(!teacher)return c.fail(res,404,"Teacher account not found.");
    if(teacher.status!=="approved")return c.fail(res,400,"Only approved teachers can receive a demo payout.");
    const reference="DEMO-"+crypto.randomUUID().toUpperCase();
    const rows=await c.insert("teacher_wallet_transactions",{
      teacher_id:teacherId,
      amount_kobo:amount*100,
      entry_type:"credit",
      description:description||"Demo teacher payout",
      reference,
      source:"admin_demo",
      created_by:user.id
    });
    await c.insert("operations_audit_log",{
      actor_id:user.id,
      action:"demo-wallet-credit",
      target_type:"teacher_wallet",
      target_id:teacherId,
      reason:"Demo payout ₦"+amount.toLocaleString("en-NG")+" · "+reference
    });
    await c.notify(teacherId,"Demo payout added","A demo payout of ₦"+amount.toLocaleString("en-NG")+" has been added to your teacher wallet.","wallet");
    return c.send(res,201,{ok:true,transaction:rows[0]});
  }catch(e){return c.fail(res,e.status||500,e.message||"Could not credit the demo wallet.");}
};
