const tickets = require('../services/ticket.service');

async function create(req, res) {
  res.status(201).json(await tickets.createTicket(req.body, req.user));
}

async function list(req, res) {
  res.json(await tickets.listTickets(req.query, req.user));
}

async function stats(req, res) {
  res.json(await tickets.getStats(req.user));
}

async function getOne(req, res) {
  res.json(await tickets.getTicket(req.params.id, req.user));
}

async function update(req, res) {
  res.json(await tickets.updateTicket(req.params.id, req.body, req.user));
}

async function updateStatus(req, res) {
  res.json(await tickets.changeStatus(req.params.id, req.body, req.user));
}

async function assign(req, res) {
  res.json(await tickets.assignTicket(req.params.id, req.body.assigneeId, req.user));
}

async function updatePriority(req, res) {
  res.json(await tickets.changePriority(req.params.id, req.body.priority, req.user));
}

async function addComment(req, res) {
  res.status(201).json(await tickets.addComment(req.params.id, req.body.body, req.user));
}

async function remove(req, res) {
  await tickets.deleteTicket(req.params.id, req.user);
  res.status(204).end();
}

module.exports = {
  create,
  list,
  stats,
  getOne,
  update,
  updateStatus,
  assign,
  updatePriority,
  addComment,
  remove,
};
