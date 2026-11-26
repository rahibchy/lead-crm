-- 0009_digest_retry.sql
-- A second attempt at 08:10 Dhaka (02:10 UTC). On Cloudflare's free plan the 08:00 request can
-- occasionally be refused (CPU limit, "Error 1102"); the app records a digest only after it was
-- sent, so the retry emails exactly the people the first run didn't reach.
select cron.unschedule(jobid) from cron.job where jobname = 'crm-daily-digest-retry';
select cron.schedule('crm-daily-digest-retry', '10 2 * * *', 'select internal.call_digest()');
