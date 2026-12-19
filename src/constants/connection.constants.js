const CONNECTION_STATUS = Object.freeze({
  PENDING: "pending",
  ACCEPTED: "accepted",
  REJECTED: "rejected",
  WITHDRAWN: "withdrawn",
  REMOVED: "removed",
});

const CONNECTION_RELATIONSHIP_STATUS = Object.freeze({
  NOT_CONNECTED: "not_connected",
  REQUEST_SENT: "request_sent",
  REQUEST_RECEIVED: "request_received",
  CONNECTED: "connected",
});

module.exports = {
  CONNECTION_STATUS,
  CONNECTION_RELATIONSHIP_STATUS,
};
