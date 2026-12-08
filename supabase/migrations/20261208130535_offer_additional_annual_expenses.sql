alter table public.athlete_school_offers add column if not exists additional_annual_expenses numeric(12,2) check (additional_annual_expenses >= 0 and additional_annual_expenses <= 10000000);
