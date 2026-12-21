import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://yuckaiztliozljyxvmes.supabase.co';

const supabasePublishableKey = 'sb_publishable_yBRYNXaGhdD8QOp31qe-rA_w7E1iaIv';

export const supabase = createClient(
  supabaseUrl,
  supabasePublishableKey
);