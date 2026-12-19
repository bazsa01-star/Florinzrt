-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create role enum
CREATE TYPE app_role AS ENUM ('igazgato', 'osztalyvezeto', 'dolgozo', 'admin', 'karbantartas', 'munkaruha');

-- Create status enum
CREATE TYPE status_type AS ENUM ('bekuldve', 'fuggo', 'folyamatban', 'kesz', 'megvalositva', 'elutasitva', 'archivalva');

-- Create profiles table
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  full_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create user_roles table
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, role)
);

-- Create departments table
CREATE TABLE public.departments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create ideas table (CRITICAL: no user_id for anonymous ideas!)
CREATE TABLE public.ideas (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_anonymous BOOLEAN DEFAULT FALSE,
  status status_type DEFAULT 'bekuldve',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create idea_departments junction table
CREATE TABLE public.idea_departments (
  idea_id UUID REFERENCES public.ideas(id) ON DELETE CASCADE,
  department_id UUID REFERENCES public.departments(id) ON DELETE CASCADE,
  PRIMARY KEY (idea_id, department_id)
);

-- Create bugs table
CREATE TABLE public.bugs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  status status_type DEFAULT 'bekuldve',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create bug_departments junction table
CREATE TABLE public.bug_departments (
  bug_id UUID REFERENCES public.bugs(id) ON DELETE CASCADE,
  department_id UUID REFERENCES public.departments(id) ON DELETE CASCADE,
  PRIMARY KEY (bug_id, department_id)
);

-- Create clothing_types table
CREATE TABLE public.clothing_types (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create clothing_sizes table
CREATE TABLE public.clothing_sizes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create clothing_requests table
CREATE TABLE public.clothing_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  clothing_type_id UUID REFERENCES public.clothing_types(id) ON DELETE RESTRICT NOT NULL,
  clothing_size_id UUID REFERENCES public.clothing_sizes(id) ON DELETE RESTRICT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  status status_type DEFAULT 'bekuldve',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create comments table (for ideas, bugs, clothing_requests)
CREATE TABLE public.comments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  content TEXT NOT NULL,
  idea_id UUID REFERENCES public.ideas(id) ON DELETE CASCADE,
  bug_id UUID REFERENCES public.bugs(id) ON DELETE CASCADE,
  clothing_request_id UUID REFERENCES public.clothing_requests(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CHECK (
    (idea_id IS NOT NULL AND bug_id IS NULL AND clothing_request_id IS NULL) OR
    (idea_id IS NULL AND bug_id IS NOT NULL AND clothing_request_id IS NULL) OR
    (idea_id IS NULL AND bug_id IS NULL AND clothing_request_id IS NOT NULL)
  )
);

-- Create change_logs table
CREATE TABLE public.change_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  table_name TEXT NOT NULL,
  record_id UUID NOT NULL,
  old_value JSONB,
  new_value JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create function to handle new user registration
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', NEW.email),
    NEW.raw_user_meta_data->>'full_name'
  );
  
  -- Assign default 'dolgozo' role
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'dolgozo');
  
  RETURN NEW;
END;
$$;

-- Create trigger for new user registration
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Create security definer function to check roles
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- Create function to get user departments
CREATE OR REPLACE FUNCTION public.get_user_departments(_user_id UUID)
RETURNS TABLE(department_id UUID, department_name TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT d.id, d.name
  FROM public.departments d
  INNER JOIN public.profiles p ON p.id = _user_id
  WHERE p.id = _user_id
$$;

-- Create function to update timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Create triggers for updated_at
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_ideas_updated_at BEFORE UPDATE ON public.ideas
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_bugs_updated_at BEFORE UPDATE ON public.bugs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_clothing_requests_updated_at BEFORE UPDATE ON public.clothing_requests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_comments_updated_at BEFORE UPDATE ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ideas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idea_departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bugs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bug_departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clothing_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clothing_sizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clothing_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.change_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies for profiles
CREATE POLICY "Users can view all profiles" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- RLS Policies for user_roles
CREATE POLICY "Users can view own roles" ON public.user_roles FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Admins can view all roles" ON public.user_roles FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can insert roles" ON public.user_roles FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update roles" ON public.user_roles FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete roles" ON public.user_roles FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

-- RLS Policies for departments
CREATE POLICY "Everyone can view departments" ON public.departments FOR SELECT USING (true);
CREATE POLICY "Admins can insert departments" ON public.departments FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update departments" ON public.departments FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete departments" ON public.departments FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

-- RLS Policies for ideas
CREATE POLICY "Users can view own ideas" ON public.ideas FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Osztályvezetők can view department ideas" ON public.ideas FOR SELECT USING (
  public.has_role(auth.uid(), 'osztalyvezeto')
);
CREATE POLICY "Igazgató and Admin can view all ideas" ON public.ideas FOR SELECT USING (
  public.has_role(auth.uid(), 'igazgato') OR public.has_role(auth.uid(), 'admin')
);
CREATE POLICY "Users can insert own ideas" ON public.ideas FOR INSERT WITH CHECK (user_id = auth.uid() OR is_anonymous = true);
CREATE POLICY "Users can update own ideas" ON public.ideas FOR UPDATE USING (user_id = auth.uid());
CREATE POLICY "Authorized users can update idea status" ON public.ideas FOR UPDATE USING (
  public.has_role(auth.uid(), 'igazgato') OR 
  public.has_role(auth.uid(), 'osztalyvezeto') OR 
  public.has_role(auth.uid(), 'admin')
);

-- RLS Policies for idea_departments
CREATE POLICY "Everyone can view idea departments" ON public.idea_departments FOR SELECT USING (true);
CREATE POLICY "Users can insert idea departments" ON public.idea_departments FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can delete idea departments" ON public.idea_departments FOR DELETE USING (true);

-- RLS Policies for bugs
CREATE POLICY "Users can view own bugs" ON public.bugs FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Igazgató can view all bugs" ON public.bugs FOR SELECT USING (public.has_role(auth.uid(), 'igazgato'));
CREATE POLICY "Karbantartás can view all bugs" ON public.bugs FOR SELECT USING (public.has_role(auth.uid(), 'karbantartas'));
CREATE POLICY "Admin can view all bugs" ON public.bugs FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can insert bugs" ON public.bugs FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users can update own bugs" ON public.bugs FOR UPDATE USING (user_id = auth.uid());
CREATE POLICY "Authorized users can update bug status" ON public.bugs FOR UPDATE USING (
  public.has_role(auth.uid(), 'igazgato') OR 
  public.has_role(auth.uid(), 'karbantartas') OR 
  public.has_role(auth.uid(), 'admin')
);

-- RLS Policies for bug_departments
CREATE POLICY "Everyone can view bug departments" ON public.bug_departments FOR SELECT USING (true);
CREATE POLICY "Users can insert bug departments" ON public.bug_departments FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can delete bug departments" ON public.bug_departments FOR DELETE USING (true);

-- RLS Policies for clothing_types
CREATE POLICY "Everyone can view clothing types" ON public.clothing_types FOR SELECT USING (true);
CREATE POLICY "Authorized users can insert clothing types" ON public.clothing_types FOR INSERT WITH CHECK (
  public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'munkaruha')
);
CREATE POLICY "Authorized users can update clothing types" ON public.clothing_types FOR UPDATE USING (
  public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'munkaruha')
);
CREATE POLICY "Authorized users can delete clothing types" ON public.clothing_types FOR DELETE USING (
  public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'munkaruha')
);

-- RLS Policies for clothing_sizes
CREATE POLICY "Everyone can view clothing sizes" ON public.clothing_sizes FOR SELECT USING (true);
CREATE POLICY "Authorized users can insert clothing sizes" ON public.clothing_sizes FOR INSERT WITH CHECK (
  public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'munkaruha')
);
CREATE POLICY "Authorized users can update clothing sizes" ON public.clothing_sizes FOR UPDATE USING (
  public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'munkaruha')
);
CREATE POLICY "Authorized users can delete clothing sizes" ON public.clothing_sizes FOR DELETE USING (
  public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'munkaruha')
);

-- RLS Policies for clothing_requests
CREATE POLICY "Users can view own clothing requests" ON public.clothing_requests FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Igazgató can view all clothing requests" ON public.clothing_requests FOR SELECT USING (public.has_role(auth.uid(), 'igazgato'));
CREATE POLICY "Munkaruha can view all clothing requests" ON public.clothing_requests FOR SELECT USING (public.has_role(auth.uid(), 'munkaruha'));
CREATE POLICY "Admin can view all clothing requests" ON public.clothing_requests FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can insert clothing requests" ON public.clothing_requests FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users can update own clothing requests" ON public.clothing_requests FOR UPDATE USING (user_id = auth.uid());
CREATE POLICY "Authorized users can update clothing request status" ON public.clothing_requests FOR UPDATE USING (
  public.has_role(auth.uid(), 'igazgato') OR 
  public.has_role(auth.uid(), 'munkaruha') OR 
  public.has_role(auth.uid(), 'admin')
);

-- RLS Policies for comments
CREATE POLICY "Users can view comments on their items" ON public.comments FOR SELECT USING (true);
CREATE POLICY "Users can insert comments" ON public.comments FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users can update own comments" ON public.comments FOR UPDATE USING (user_id = auth.uid());
CREATE POLICY "Users can delete own comments" ON public.comments FOR DELETE USING (user_id = auth.uid());

-- RLS Policies for change_logs
CREATE POLICY "Admins can view all change logs" ON public.change_logs FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "System can insert change logs" ON public.change_logs FOR INSERT WITH CHECK (true);

-- Insert default departments
INSERT INTO public.departments (name) VALUES
  ('Gyártás'),
  ('Iroda'),
  ('Karbantartás'),
  ('IT'),
  ('Raktár');

-- Insert default clothing types
INSERT INTO public.clothing_types (name) VALUES
  ('Póló'),
  ('Nadrág'),
  ('Dzseki'),
  ('Cipő'),
  ('Sapka'),
  ('Kesztyű');

-- Insert default clothing sizes
INSERT INTO public.clothing_sizes (name) VALUES
  ('XS'),
  ('S'),
  ('M'),
  ('L'),
  ('XL'),
  ('XXL'),
  ('38'),
  ('39'),
  ('40'),
  ('41'),
  ('42'),
  ('43'),
  ('44'),
  ('45');