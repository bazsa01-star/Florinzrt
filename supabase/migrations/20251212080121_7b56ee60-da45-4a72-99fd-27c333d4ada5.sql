
-- Add DELETE policies for bugs table
CREATE POLICY "Users can delete own bugs" 
ON public.bugs 
FOR DELETE 
USING (user_id = auth.uid());

CREATE POLICY "Admin can delete all bugs" 
ON public.bugs 
FOR DELETE 
USING (has_role(auth.uid(), 'admin'::app_role));

-- Add DELETE policies for ideas table
CREATE POLICY "Users can delete own ideas" 
ON public.ideas 
FOR DELETE 
USING (user_id = auth.uid());

CREATE POLICY "Admin can delete all ideas" 
ON public.ideas 
FOR DELETE 
USING (has_role(auth.uid(), 'admin'::app_role));

-- Add DELETE policies for clothing_requests table
CREATE POLICY "Users can delete own clothing requests" 
ON public.clothing_requests 
FOR DELETE 
USING (user_id = auth.uid());

CREATE POLICY "Admin can delete all clothing requests" 
ON public.clothing_requests 
FOR DELETE 
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Munkaruha can delete all clothing requests" 
ON public.clothing_requests 
FOR DELETE 
USING (has_role(auth.uid(), 'munkaruha'::app_role));
