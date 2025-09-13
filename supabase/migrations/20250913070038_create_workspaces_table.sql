-- Create workspaces table
CREATE TABLE IF NOT EXISTS workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  settings JSONB DEFAULT '{"isPublic": false, "allowInvites": true, "defaultRole": "member"}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_workspaces_owner_id ON workspaces(owner_id);
CREATE INDEX IF NOT EXISTS idx_workspaces_name ON workspaces(name);
CREATE INDEX IF NOT EXISTS idx_workspaces_created_at ON workspaces(created_at);
CREATE INDEX IF NOT EXISTS idx_workspaces_public ON workspaces((settings->>'isPublic')) 
  WHERE (settings->>'isPublic')::boolean = true;

-- Enable Row Level Security
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;

-- Create policies for workspaces table
-- Workspace owners can do everything
CREATE POLICY "Workspace owners have full access" ON workspaces
  FOR ALL USING (auth.uid() = owner_id);

-- Public workspaces can be viewed by anyone
CREATE POLICY "Public workspaces can be viewed" ON workspaces
  FOR SELECT USING ((settings->>'isPublic')::boolean = true);

-- Create trigger for workspaces table
CREATE TRIGGER update_workspaces_updated_at 
  BEFORE UPDATE ON workspaces 
  FOR EACH ROW 
  EXECUTE FUNCTION update_updated_at_column();

-- Add comments for documentation
COMMENT ON TABLE workspaces IS 'Workspaces for organizing todos and team collaboration';
COMMENT ON COLUMN workspaces.owner_id IS 'User who created and owns the workspace';
COMMENT ON COLUMN workspaces.settings IS 'Workspace configuration and permissions';