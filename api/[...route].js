const routes = {
  "auth": "./_routes/auth.js",
  "health": "./_routes/health.js",
  "operations/actions": "./_routes/operations-actions.js",
  "operations/data": "./_routes/operations-data.js",
  "operations/wallet": "./_routes/operations-wallet.js",
  "paystack/initialize": "./_routes/paystack-initialize.js",
  "paystack/verify": "./_routes/paystack-verify.js",
  "student/actions": "./_routes/student-actions.js",
  "student/data": "./_routes/student-data.js",
  "teacher/actions": "./_routes/teacher-actions.js",
  "teacher/data": "./_routes/teacher-data.js",
  "teacher/register": "./_routes/teacher-register.js",
  "tutor-application": "./_routes/tutor-application.js"
};
module.exports = async function(req, res) {
  const pathname = String(req.url || "").split("?")[0].replace(/^\/api\//, "").replace(/\/$/, "");
  const action = pathname.startsWith("auth/") ? pathname.slice(5) : "";
  const key = action ? "auth" : pathname;
  const target = routes[key];
  if (!target) {
    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ error: "API endpoint not found." }));
  }
  if (action) req.query = { ...(req.query || {}), action };
  return require(target)(req, res);
};
