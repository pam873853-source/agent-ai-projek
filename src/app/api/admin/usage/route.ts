import { route, json } from "@/lib/api";
import { query } from "@/lib/db";

export const GET = route(async () => {
  const [byProvider, byAgent, errors, daily] = await Promise.all([
    query(`SELECT provider, model, count(*)::int AS requests, count(*) FILTER (WHERE NOT success)::int AS errors,
                  coalesce(sum(input_tokens),0)::int AS input_tokens, coalesce(sum(output_tokens),0)::int AS output_tokens, coalesce(avg(latency_ms),0)::int AS avg_latency
             FROM api_usage GROUP BY provider, model ORDER BY requests DESC`),
    query(`SELECT agent_id, count(*)::int AS requests, coalesce(sum(input_tokens + output_tokens),0)::int AS tokens FROM api_usage GROUP BY agent_id ORDER BY tokens DESC`),
    query(`SELECT u.id, u.agent_id, u.provider, u.model, u.error, u.latency_ms, u.created_at, us.username FROM api_usage u LEFT JOIN users us ON us.id = u.user_id WHERE NOT u.success ORDER BY u.id DESC LIMIT 50`),
    query(`SELECT to_char(created_at::date, 'YYYY-MM-DD') AS day, count(*)::int AS requests, coalesce(sum(input_tokens + output_tokens),0)::int AS tokens FROM api_usage WHERE created_at > now() - interval '14 days' GROUP BY 1 ORDER BY 1`),
  ]);
  return json({ byProvider, byAgent, errors, daily });
}, { admin: true });
