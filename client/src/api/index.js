import http from './http';

const data = (promise) => promise.then((res) => res.data);

export const authApi = {
  login: (credentials) => data(http.post('/auth/login', credentials)),
  register: (payload) => data(http.post('/auth/register', payload)),
  me: () => data(http.get('/auth/me')),
};

export const ticketsApi = {
  list: (params) => data(http.get('/tickets', { params })),
  stats: () => data(http.get('/tickets/stats')),
  get: (id) => data(http.get(`/tickets/${id}`)),
  create: (payload) => data(http.post('/tickets', payload)),
  update: (id, changes) => data(http.patch(`/tickets/${id}`, changes)),
  changeStatus: (id, status, note) => data(http.patch(`/tickets/${id}/status`, { status, note })),
  assign: (id, assigneeId) => data(http.patch(`/tickets/${id}/assign`, { assigneeId })),
  changePriority: (id, priority) => data(http.patch(`/tickets/${id}/priority`, { priority })),
  comment: (id, body) => data(http.post(`/tickets/${id}/comments`, { body })),
  remove: (id) => data(http.delete(`/tickets/${id}`)),
};

export const usersApi = {
  list: (role) => data(http.get('/users', { params: role ? { role } : {} })),
  create: (payload) => data(http.post('/users', payload)),
};
