-- Create workspace_members table for managing team membership
CREATE TABLE IF NOT EXISTS workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(50) NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  permissions JSONB DEFAULT '{"canCreateTodos": true, "canEditTodos": false, "canDeleteTodos": false, "canInviteMembers": false}',
  invited_by UUID REFERENCES users(id),
  invited_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  joined_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(workspace_id, user_id)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_workspace_members_workspace_id ON workspace_members(workspace_id);
CREATE INDEX IF NOT EXISTS idx_workspace_members_user_id ON workspace_members(user_id);
CREATE INDEX IF NOT EXISTS idx_workspace_members_role ON workspace_members(role);
CREATE INDEX IF NOT EXISTS idx_workspace_members_workspace_user ON workspace_members(workspace_id, user_id);

-- Enable Row Level Security
ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;

-- Create policies for workspace_members table
-- Users can view their own memberships
CREATE POLICY "Users can view own memberships" ON workspace_members
  FOR SELECT USING (auth.uid() = user_id);

-- Workspace owners and admins can view all members
CREATE POLICY "Workspace owners and admins can view members" ON workspace_members
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM workspaces w
      WHERE w.id = workspace_id 
      AND w.owner_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM workspace_members wm
      WHERE wm.workspace_id = workspace_members.workspace_id
      AND wm.user_id = auth.uid()
      AND wm.role IN ('owner', 'admin')
    )
  );

-- Workspace owners can manage all memberships
CREATE POLICY "Workspace owners can manage memberships" ON workspace_members
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM workspaces w
      WHERE w.id = workspace_id 
      AND w.owner_id = auth.uid()
    )
  );

-- Admins can invite new members
CREATE POLICY "Admins can invite members" ON workspace_members
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM workspace_members wm
      WHERE wm.workspace_id = workspace_members.workspace_id
      AND wm.user_id = auth.uid()
      AND wm.role IN ('owner', 'admin')
    )
  );

-- Create trigger for workspace_members table
CREATE TRIGGER update_workspace_members_updated_at 
  BEFORE UPDATE ON workspace_members 
  FOR EACH ROW 
  EXECUTE FUNCTION update_updated_at_column();

-- Add workspace member view policy to workspaces table
CREATE POLICY "Workspace members can view" ON workspaces
  FOR SELECT USING (
    auth.uid() = owner_id OR
    EXISTS (
      SELECT 1 FROM workspace_members 
      WHERE workspace_id = workspaces.id 
      AND user_id = auth.uid()
    ) OR
    (settings->>'isPublic')::boolean = true
  );

-- Add comments for documentation
COMMENT ON TABLE workspace_members IS 'Manages user membership and roles within workspaces';
COMMENT ON COLUMN workspace_members.role IS 'User role: owner, admin, member, viewer';
COMMENT ON COLUMN workspace_members.permissions IS 'Granular permissions for workspace actions';
COMMENT ON COLUMN workspace_members.invited_at IS 'When the invitation was sent';
COMMENT ON COLUMN workspace_members.joined_at IS 'When the user accepted the invitation';