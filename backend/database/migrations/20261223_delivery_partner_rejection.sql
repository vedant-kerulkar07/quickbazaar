-- Migration: add assignment rejection support
-- Run manually against a backup/test database before deployment.
-- This preserves all existing assignment history values.

ALTER TABLE delivery_assignment_history
    MODIFY COLUMN assignment_status ENUM(
        'assigned',
        'accepted',
        'picked_up',
        'in_transit',
        'delivered',
        'failed',
        'rejected'
    ) NOT NULL DEFAULT 'assigned';
