const c=require("../_lib/core");
module.exports=async function(req,res){if(!c.method(req,"POST"))return;c.clearSession(res);return c.send(res,200,{ok:true});};