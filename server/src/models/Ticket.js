const mongoose = require('mongoose');
const {
  CATEGORIES,
  PRIORITIES,
  PRIORITY_RANK,
  STATUS_LIST,
  STATUSES,
} = require('../config/constants');
const { computeDueAt, isOverdue } = require('../services/sla');
const toJSONPlugin = require('./plugins/toJSON');

const { ObjectId } = mongoose.Schema.Types;

const commentSchema = new mongoose.Schema(
  {
    author: { type: ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, trim: true, maxlength: 1000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
commentSchema.plugin(toJSONPlugin);

/** Append-only audit trail: who did what to the ticket, and when. */
const historySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ['created', 'edited', 'assigned', 'status_changed', 'priority_changed'],
      required: true,
    },
    from: { type: String, default: null },
    to: { type: String, default: null },
    note: { type: String, default: null, maxlength: 500 },
    by: { type: ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: 'at', updatedAt: false } }
);
historySchema.plugin(toJSONPlugin);

const ticketSchema = new mongoose.Schema(
  {
    ticketNo: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true, minlength: 5, maxlength: 120 },
    description: { type: String, required: true, trim: true, minlength: 10, maxlength: 2000 },
    category: { type: String, enum: CATEGORIES, required: true },
    priority: { type: String, enum: PRIORITIES, default: 'medium' },
    priorityRank: { type: Number, min: 1, max: 4 },
    location: {
      building: { type: String, required: true, trim: true, maxlength: 80 },
      room: { type: String, trim: true, maxlength: 40, default: '' },
    },
    status: { type: String, enum: STATUS_LIST, default: STATUSES.OPEN },
    reporter: { type: ObjectId, ref: 'User', required: true },
    assignee: { type: ObjectId, ref: 'User', default: null },
    dueAt: { type: Date },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    resolutionNote: { type: String, trim: true, maxlength: 1000, default: null },
    comments: { type: [commentSchema], default: [] },
    history: { type: [historySchema], default: [] },
  },
  {
    timestamps: true,
    // Two people saving the same ticket at once: the second save fails with
    // a VersionError (→ HTTP 409) instead of silently overwriting the first.
    optimisticConcurrency: true,
  }
);

ticketSchema.virtual('isOverdue').get(function overdue() {
  return isOverdue(this);
});

ticketSchema.plugin(toJSONPlugin);

// Keep derived fields (sort rank, SLA due date) in sync with priority.
ticketSchema.pre('validate', function syncDerivedFields() {
  if (this.isNew || this.isModified('priority')) {
    this.priorityRank = PRIORITY_RANK[this.priority];
    this.dueAt = computeDueAt(this.priority, this.createdAt || new Date());
  }
});

// Indexes for the list screen's filters and the per-role scoping.
ticketSchema.index({ status: 1, priorityRank: -1, createdAt: -1 });
ticketSchema.index({ reporter: 1, createdAt: -1 });
ticketSchema.index({ assignee: 1, status: 1 });
ticketSchema.index({ category: 1 });

module.exports = mongoose.model('Ticket', ticketSchema);
