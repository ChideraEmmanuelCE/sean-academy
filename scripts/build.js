const fs=require("node:fs");
const path=require("node:path");
const {execFileSync}=require("node:child_process");
const required=[
  "index.html","app.js","styles.css","api/_lib/core.js","api/[...route].js",
  "server/routes/auth.js","server/routes/teacher-register.js","server/routes/teacher-data.js","server/routes/teacher-actions.js",
  "server/routes/tutor-application.js","server/routes/student-data.js","server/routes/student-actions.js",
  "server/routes/operations-data.js","server/routes/operations-actions.js","server/routes/operations-wallet.js",
  "server/routes/paystack-initialize.js","server/routes/paystack-verify.js",
  "supabase/migrations/20261225_school_learning_workflows.sql","supabase/migrations/20261225_teacher_wallet_demo.sql"
];
const missing=required.filter(file=>!fs.existsSync(path.resolve(process.cwd(),file)));
if(missing.length){console.error("Sean Online School build failed. Missing files:",missing.join(", "));process.exit(1);}
const jsFiles=[path.resolve(process.cwd(),"app.js"),path.resolve(process.cwd(),"sw.js")];
function walk(dir){for(const item of fs.readdirSync(dir,{withFileTypes:true})){const full=path.join(dir,item.name);if(item.isDirectory()){if(item.name!=="node_modules")walk(full);}else if(item.name.endsWith(".js"))jsFiles.push(full);}}
walk(path.resolve(process.cwd(),"api"));
walk(path.resolve(process.cwd(),"server"));
walk(path.resolve(process.cwd(),"scripts"));
for(const file of jsFiles)execFileSync(process.execPath,["--check",file],{stdio:"inherit"});
const frontend=fs.readFileSync("app.js","utf8");
if(/SUPABASE_SECRET_KEY|PAYSTACK_SECRET_KEY|sk_live_|sk_test_/.test(frontend)){console.error("A server-only credential appears in the browser bundle.");process.exit(1);}
console.log("Sean Online School build checks passed.");
console.log(jsFiles.length+" server and build JavaScript files passed syntax checks.");
