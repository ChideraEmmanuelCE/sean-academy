module.exports = function handler(_request, response) {
  response.status(200).json({
    ok: true,
    service: "Sean Online School",
    mode: "frontend-preview",
    message: "The school interface is online. Supabase authentication, database services, and Paystack payments still need configuration."
  });
};
