-- =====================================================================
-- VERIDEX — sample seed data (all institutions, codes and schemes are SAMPLE data)
-- =====================================================================

insert into public.states (code, name) values
  ('RJ', 'Rajasthan'),
  ('MH', 'Maharashtra'),
  ('KA', 'Karnataka'),
  ('DL', 'Delhi'),
  ('UP', 'Uttar Pradesh'),
  ('BR', 'Bihar'),
  ('TN', 'Tamil Nadu'),
  ('GJ', 'Gujarat');

insert into public.institutions (aishe_code, name, state_code, district, city) values
  ('C-90001', 'Sahyadri Institute of Engineering (Sample)',      'MH', 'Pune',             'Pune'),
  ('C-90002', 'Deccan College of Commerce & Arts (Sample)',      'MH', 'Pune',             'Pune'),
  ('C-90003', 'Western Ghats Institute of Technology (Sample)',  'MH', 'Mumbai Suburban',  'Mumbai'),
  ('C-90004', 'Godavari Valley Polytechnic (Sample)',            'MH', 'Nashik',           'Nashik'),
  ('C-90011', 'Cauvery Institute of Science (Sample)',           'KA', 'Bengaluru Urban',  'Bengaluru'),
  ('C-90012', 'Mysuru College of Pharmacy (Sample)',             'KA', 'Mysuru',           'Mysuru'),
  ('C-90021', 'Yamuna Institute of Management (Sample)',         'DL', 'New Delhi',        'New Delhi'),
  ('C-90022', 'Indraprastha College of Nursing (Sample)',        'DL', 'South Delhi',      'New Delhi'),
  ('C-90031', 'Ganga Institute of Technology (Sample)',          'UP', 'Gautam Buddha Nagar', 'Noida'),
  ('C-90041', 'Marina College of Engineering (Sample)',          'TN', 'Chennai',          'Chennai'),
  ('C-90051', 'Sabarmati Institute of Design (Sample)',          'GJ', 'Ahmedabad',        'Ahmedabad'),
  ('C-90061', 'Aravalli College of Science (Sample)',            'RJ', 'Jaipur',           'Jaipur');

insert into public.schemes (name, home_state_code, authority_name, description) values
  ('Post-Matric Scholarship for SC Students (Sample)', 'RJ',
   'Social Justice & Empowerment Dept., Rajasthan (Sample)',
   'Tuition fee reimbursement and maintenance allowance for SC students in post-matric courses.'),
  ('Post-Matric Scholarship for OBC Students (Sample)', 'RJ',
   'Social Justice & Empowerment Dept., Rajasthan (Sample)',
   'Assistance for OBC students pursuing post-matric education.'),
  ('Post-Matric Scholarship for SC/ST Students (Sample)', 'BR',
   'SC & ST Welfare Dept., Bihar (Sample)',
   'Post-matric assistance for SC/ST students of Bihar domicile.'),
  ('Post-Matric Scholarship for OBC/EBC Students (Sample)', 'UP',
   'Social Welfare Dept., Uttar Pradesh (Sample)',
   'Post-matric assistance for OBC/EBC students of UP domicile.');
