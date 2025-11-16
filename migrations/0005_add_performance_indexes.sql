-- Performance indexes migration
-- Adds strategic indexes to improve query performance across the application
-- These are safe, additive changes that won't break existing functionality

-- CRITICAL: Multi-tenant isolation indexes
-- These speed up the most common query pattern: filtering by school_id
CREATE INDEX IF NOT EXISTS idx_children_school_id ON children(school_id);
CREATE INDEX IF NOT EXISTS idx_teachers_school_id ON teachers(school_id);
CREATE INDEX IF NOT EXISTS idx_admins_school_id ON admins(school_id);
CREATE INDEX IF NOT EXISTS idx_admins_county_id ON admins(county_id);
CREATE INDEX IF NOT EXISTS idx_schools_county_id ON schools(county_id);

-- Foreign key indexes for JOIN performance
CREATE INDEX IF NOT EXISTS idx_children_parent_id ON children(parent_id);
CREATE INDEX IF NOT EXISTS idx_check_in_events_child_id ON check_in_events(child_id);
CREATE INDEX IF NOT EXISTS idx_check_in_events_parent_id ON check_in_events(parent_id);
CREATE INDEX IF NOT EXISTS idx_authorized_pickup_parent_id ON authorized_pickup_persons(parent_id);
CREATE INDEX IF NOT EXISTS idx_carpool_members_carpool_id ON carpool_members(carpool_id);
CREATE INDEX IF NOT EXISTS idx_carpool_members_parent_id ON carpool_members(parent_id);
CREATE INDEX IF NOT EXISTS idx_carpool_members_child_id ON carpool_members(child_id);
CREATE INDEX IF NOT EXISTS idx_late_pickups_parent_id ON late_pickups(parent_id);
CREATE INDEX IF NOT EXISTS idx_late_pickups_child_id ON late_pickups(child_id);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_parent_id ON push_subscriptions(parent_id);

-- Location tracking indexes for geofencing queries
CREATE INDEX IF NOT EXISTS idx_location_tracking_session_id ON location_tracking(session_id);
CREATE INDEX IF NOT EXISTS idx_location_tracking_geofence_id ON location_tracking(geofence_id);
CREATE INDEX IF NOT EXISTS idx_geofence_events_session_id ON geofence_events(session_id);
CREATE INDEX IF NOT EXISTS idx_geofence_events_geofence_id ON geofence_events(geofence_id);

-- Timestamp indexes for time-based queries and analytics
CREATE INDEX IF NOT EXISTS idx_check_in_events_checked_in_at ON check_in_events(checked_in_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp);
CREATE INDEX IF NOT EXISTS idx_location_tracking_timestamp ON location_tracking(timestamp);
CREATE INDEX IF NOT EXISTS idx_geofence_events_timestamp ON geofence_events(timestamp);

-- Status/filter indexes for common WHERE clauses
CREATE INDEX IF NOT EXISTS idx_check_in_events_status ON check_in_events(status);
CREATE INDEX IF NOT EXISTS idx_authorized_pickup_is_active ON authorized_pickup_persons(is_active);
CREATE INDEX IF NOT EXISTS idx_schools_is_active ON schools(is_active);
CREATE INDEX IF NOT EXISTS idx_counties_is_active ON counties(is_active);
CREATE INDEX IF NOT EXISTS idx_announcements_is_active ON announcements(is_active);
CREATE INDEX IF NOT EXISTS idx_parents_is_active ON parents(is_active);
CREATE INDEX IF NOT EXISTS idx_teachers_is_active ON teachers(is_active);
CREATE INDEX IF NOT EXISTS idx_admins_is_active ON admins(is_active);

-- Composite indexes for common query patterns
-- Example: "Get all check-ins for a child today"
CREATE INDEX IF NOT EXISTS idx_check_ins_child_date ON check_in_events(child_id, checked_in_at DESC);

-- Example: "Get all active authorized pickups for a parent"
CREATE INDEX IF NOT EXISTS idx_authorized_pickup_parent_active ON authorized_pickup_persons(parent_id, is_active);

-- Example: "Get children by school and parent" (for dashboard)
CREATE INDEX IF NOT EXISTS idx_children_school_parent ON children(school_id, parent_id);

-- Audit log performance for compliance queries
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource_type ON audit_logs(resource_type);

-- Data subject requests for GDPR compliance
CREATE INDEX IF NOT EXISTS idx_data_subject_requests_requester ON data_subject_requests(requester_id);
CREATE INDEX IF NOT EXISTS idx_data_subject_requests_status ON data_subject_requests(status);

-- Privacy consents for compliance lookups
CREATE INDEX IF NOT EXISTS idx_privacy_consents_parent_id ON privacy_consents(parent_id);
CREATE INDEX IF NOT EXISTS idx_privacy_consents_child_id ON privacy_consents(child_id);

-- Analytics indexes (these help with reporting queries)
CREATE INDEX IF NOT EXISTS idx_check_in_events_day_of_week ON check_in_events(day_of_week);
CREATE INDEX IF NOT EXISTS idx_check_in_events_hour_of_day ON check_in_events(hour_of_day);

-- Comment for documentation
COMMENT ON INDEX idx_children_school_id IS 'Critical for multi-tenant data isolation - speeds up school-specific queries';
COMMENT ON INDEX idx_check_ins_child_date IS 'Composite index for dashboard "todays pickups" query';
COMMENT ON INDEX idx_children_school_parent IS 'Composite index for parent dashboard child list';
