const routes = {
  "auth": "../server/routes/auth.js",
  "health": "../server/routes/health.js",
  "operations/actions": "../server/routes/operations-actions.js",
  "operations/data": "../server/routes/operations-data.js",
  "operations/wallet": "../server/routes/operations-wallet.js",
  "paystack/initialize": "../server/routes/paystack-initialize.js",
  "paystack/verify": "../server/routes/paystack-verify.js",
  "student/actions": "../server/routes/student-actions.js",
  "student/data": "../server/routes/student-data.js",
  "teacher/actions": "../server/routes/teacher-actions.js",
  "teacher/data": "../server/routes/teacher-data.js",
  "teacher/register": "../server/routes/teacher-register.js",
  "tutor-application": "../server/routes/tutor-application.js"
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
