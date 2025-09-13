-- Create todos table
CREATE TABLE IF NOT EXISTS todos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(500) NOT NULL,
  description TEXT,
  completed BOOLEAN DEFAULT false,
  priority VARCHAR(50) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  due_date TIMESTAMP WITH TIME ZONE,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES todos(id) ON DELETE CASCADE,
  order_index INTEGER DEFAULT 0,
  tags TEXT[] DEFAULT '{}',
  metadata JSONB DEFAULT '{}',
  completed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create todo_assignees junction table for many-to-many relationship
CREATE TABLE IF NOT EXISTS todo_assignees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  todo_id UUID NOT NULL REFERENCES todos(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by UUID NOT NULL REFERENCES users(id),
  assigned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(todo_id, user_id)
);

-- Create todo_attachments table
CREATE TABLE IF NOT EXISTS todo_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  todo_id UUID NOT NULL REFERENCES todos(id) ON DELETE CASCADE,
  filename VARCHAR(255) NOT NULL,
  url TEXT NOT NULL,
  mime_type VARCHAR(100),
  size_bytes INTEGER,
  uploaded_by UUID NOT NULL REFERENCES users(id),
  uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create todo_comments table
CREATE TABLE IF NOT EXISTS todo_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  todo_id UUID NOT NULL REFERENCES todos(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  mentions UUID[] DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_todos_workspace_id ON todos(workspace_id);
CREATE INDEX IF NOT EXISTS idx_todos_created_by ON todos(created_by);
CREATE INDEX IF NOT EXISTS idx_todos_parent_id ON todos(parent_id);
CREATE INDEX IF NOT EXISTS idx_todos_completed ON todos(completed);
CREATE INDEX IF NOT EXISTS idx_todos_priority ON todos(priority);
CREATE INDEX IF NOT EXISTS idx_todos_due_date ON todos(due_date);
CREATE INDEX IF NOT EXISTS idx_todos_tags ON todos USING GIN(tags);
CREATE INDEX IF NOT EXISTS idx_todos_created_at ON todos(created_at);
CREATE INDEX IF NOT EXISTS idx_todos_order ON todos(workspace_id, order_index);

CREATE INDEX IF NOT EXISTS idx_todo_assignees_todo_id ON todo_assignees(todo_id);
CREATE INDEX IF NOT EXISTS idx_todo_assignees_user_id ON todo_assignees(user_id);

CREATE INDEX IF NOT EXISTS idx_todo_attachments_todo_id ON todo_attachments(todo_id);

CREATE INDEX IF NOT EXISTS idx_todo_comments_todo_id ON todo_comments(todo_id);
CREATE INDEX IF NOT EXISTS idx_todo_comments_user_id ON todo_comments(user_id);

-- Enable Row Level Security
ALTER TABLE todos ENABLE ROW LEVEL SECURITY;
ALTER TABLE todo_assignees ENABLE ROW LEVEL SECURITY;
ALTER TABLE todo_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE todo_comments ENABLE ROW LEVEL SECURITY;

-- Create policies for todos table
-- Users can view todos in workspaces they belong to
CREATE POLICY "Users can view workspace todos" ON todos
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM workspaces w
      WHERE w.id = workspace_id
      AND (
        w.owner_id = auth.uid() OR
        EXISTS (
          SELECT 1 FROM workspace_members wm
          WHERE wm.workspace_id = w.id
          AND wm.user_id = auth.uid()
        ) OR
        (w.settings->>'isPublic')::boolean = true
      )
    )
  );

-- Users can create todos in workspaces they belong to
CREATE POLICY "Users can create todos in their workspaces" ON todos
  FOR INSERT WITH CHECK (
    auth.uid() = created_by AND
    EXISTS (
      SELECT 1 FROM workspaces w
      WHERE w.id = workspace_id
      AND (
        w.owner_id = auth.uid() OR
        EXISTS (
          SELECT 1 FROM workspace_members wm
          WHERE wm.workspace_id = w.id
          AND wm.user_id = auth.uid()
          AND (wm.permissions->>'canCreateTodos')::boolean = true
        )
      )
    )
  );

-- Users can update todos they created or have permission to edit
CREATE POLICY "Users can update todos with permission" ON todos
  FOR UPDATE USING (
    created_by = auth.uid() OR
    EXISTS (
      SELECT 1 FROM workspaces w
      WHERE w.id = workspace_id
      AND w.owner_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM workspace_members wm
      JOIN workspaces w ON w.id = wm.workspace_id
      WHERE w.id = workspace_id
      AND wm.user_id = auth.uid()
      AND (wm.permissions->>'canEditTodos')::boolean = true
    )
  );

-- Users can delete todos they created or have permission to delete
CREATE POLICY "Users can delete todos with permission" ON todos
  FOR DELETE USING (
    created_by = auth.uid() OR
    EXISTS (
      SELECT 1 FROM workspaces w
      WHERE w.id = workspace_id
      AND w.owner_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM workspace_members wm
      JOIN workspaces w ON w.id = wm.workspace_id
      WHERE w.id = workspace_id
      AND wm.user_id = auth.uid()
      AND (wm.permissions->>'canDeleteTodos')::boolean = true
    )
  );

-- Policies for todo_assignees
CREATE POLICY "Users can view todo assignees" ON todo_assignees
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM todos t
      JOIN workspaces w ON w.id = t.workspace_id
      WHERE t.id = todo_id
      AND (
        w.owner_id = auth.uid() OR
        EXISTS (
          SELECT 1 FROM workspace_members wm
          WHERE wm.workspace_id = w.id
          AND wm.user_id = auth.uid()
        )
      )
    )
  );

CREATE POLICY "Users can manage todo assignees" ON todo_assignees
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM todos t
      JOIN workspaces w ON w.id = t.workspace_id
      WHERE t.id = todo_id
      AND (
        t.created_by = auth.uid() OR
        w.owner_id = auth.uid() OR
        EXISTS (
          SELECT 1 FROM workspace_members wm
          WHERE wm.workspace_id = w.id
          AND wm.user_id = auth.uid()
          AND wm.role IN ('admin', 'owner')
        )
      )
    )
  );

-- Policies for todo_attachments
CREATE POLICY "Users can view todo attachments" ON todo_attachments
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM todos t
      JOIN workspaces w ON w.id = t.workspace_id
      WHERE t.id = todo_id
      AND (
        w.owner_id = auth.uid() OR
        EXISTS (
          SELECT 1 FROM workspace_members wm
          WHERE wm.workspace_id = w.id
          AND wm.user_id = auth.uid()
        )
      )
    )
  );

CREATE POLICY "Users can upload attachments" ON todo_attachments
  FOR INSERT WITH CHECK (
    auth.uid() = uploaded_by AND
    EXISTS (
      SELECT 1 FROM todos t
      JOIN workspaces w ON w.id = t.workspace_id
      WHERE t.id = todo_id
      AND (
        w.owner_id = auth.uid() OR
        EXISTS (
          SELECT 1 FROM workspace_members wm
          WHERE wm.workspace_id = w.id
          AND wm.user_id = auth.uid()
        )
      )
    )
  );

-- Policies for todo_comments
CREATE POLICY "Users can view todo comments" ON todo_comments
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM todos t
      JOIN workspaces w ON w.id = t.workspace_id
      WHERE t.id = todo_id
      AND (
        w.owner_id = auth.uid() OR
        EXISTS (
          SELECT 1 FROM workspace_members wm
          WHERE wm.workspace_id = w.id
          AND wm.user_id = auth.uid()
        )
      )
    )
  );

CREATE POLICY "Users can create comments" ON todo_comments
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (
      SELECT 1 FROM todos t
      JOIN workspaces w ON w.id = t.workspace_id
      WHERE t.id = todo_id
      AND (
        w.owner_id = auth.uid() OR
        EXISTS (
          SELECT 1 FROM workspace_members wm
          WHERE wm.workspace_id = w.id
          AND wm.user_id = auth.uid()
        )
      )
    )
  );

CREATE POLICY "Users can update own comments" ON todo_comments
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own comments" ON todo_comments
  FOR DELETE USING (auth.uid() = user_id);

-- Create triggers for updated_at
CREATE TRIGGER update_todos_updated_at 
  BEFORE UPDATE ON todos 
  FOR EACH ROW 
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_todo_comments_updated_at 
  BEFORE UPDATE ON todo_comments 
  FOR EACH ROW 
  EXECUTE FUNCTION update_updated_at_column();

-- Create function to automatically set completed_at when todo is completed
CREATE OR REPLACE FUNCTION set_completed_at()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.completed = false AND NEW.completed = true THEN
    NEW.completed_at = NOW();
  ELSIF OLD.completed = true AND NEW.completed = false THEN
    NEW.completed_at = NULL;
  END IF;
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Create trigger for setting completed_at
CREATE TRIGGER set_todos_completed_at 
  BEFORE UPDATE ON todos 
  FOR EACH ROW 
  EXECUTE FUNCTION set_completed_at();

-- Add comments for documentation
COMMENT ON TABLE todos IS 'Tasks and todo items within workspaces';
COMMENT ON COLUMN todos.priority IS 'Priority level: low, medium, high, urgent';
COMMENT ON COLUMN todos.parent_id IS 'Parent todo for creating subtasks';
COMMENT ON COLUMN todos.order_index IS 'Display order within the workspace';
COMMENT ON COLUMN todos.tags IS 'Array of tags for categorization';
COMMENT ON COLUMN todos.completed_at IS 'Timestamp when todo was marked complete';

COMMENT ON TABLE todo_assignees IS 'Users assigned to specific todos';
COMMENT ON TABLE todo_attachments IS 'File attachments for todos';
COMMENT ON TABLE todo_comments IS 'Comments and discussions on todos';