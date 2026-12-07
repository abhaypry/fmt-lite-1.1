// Supabase Edge Function entry: https://<project>.supabase.co/functions/v1/api/...
// The function is named `api`, so Express sees paths starting with /api/.
import { app } from './app.js';

app.listen(8000);
