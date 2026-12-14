import api from './api';

export const getStats = () => api.get('/admin/stats');
export const getUsers = (params, config = {}) => api.get('/admin/users', { ...config, params });
export const getUser = (id) => api.get(`/admin/users/${id}`);
export const toggleUserStatus = (id) => api.put(`/admin/users/${id}/status`);
export const getAdminTransactions = (params) => api.get('/admin/transactions', { params });
export const getAdminAccounts = (params) => api.get('/admin/accounts', { params });
