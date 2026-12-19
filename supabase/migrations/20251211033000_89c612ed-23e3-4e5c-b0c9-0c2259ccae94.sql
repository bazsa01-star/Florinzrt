-- Create user_departments junction table
CREATE TABLE IF NOT EXISTS public.user_departments (
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, department_id)
);

-- Enable RLS
ALTER TABLE public.user_departments ENABLE ROW LEVEL SECURITY;

-- Policies for user_departments
CREATE POLICY "Everyone can view user_departments" ON public.user_departments
FOR SELECT USING (true);

CREATE POLICY "Admins can manage user_departments" ON public.user_departments
FOR ALL USING (has_role(auth.uid(), 'admin'::app_role));

-- Update RLS for ideas to allow anonymous submissions
DROP POLICY IF EXISTS "Users can insert own ideas" ON public.ideas;
CREATE POLICY "Users can insert ideas" ON public.ideas
FOR INSERT WITH CHECK (
    (user_id = auth.uid()) OR 
    (user_id IS NULL AND is_anonymous = true)
);