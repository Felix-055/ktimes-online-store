let defaultRepository;

function createFirestoreOrderRepository({ db, fieldValue }) {
  if (!db || !fieldValue || typeof fieldValue.serverTimestamp !== 'function') {
    throw new TypeError('A Firestore database and FieldValue implementation are required.');
  }

  const orders = db.collection('paymentOrders');
  const references = db.collection('paystackPaymentReferences');

  return {
    async checkAvailability() {
      await orders.limit(1).get();
      return true;
    },

    async createPendingOrder(order) {
      await orders.doc(order.orderId).create({
        ...order,
        status: 'initializing',
        createdAt: fieldValue.serverTimestamp(),
        updatedAt: fieldValue.serverTimestamp()
      });
    },

    async attachReference(orderId, reference) {
      return db.runTransaction(async transaction => {
        const orderRef = orders.doc(orderId);
        const referenceRef = references.doc(reference);
        const [orderSnapshot, referenceSnapshot] = await Promise.all([
          transaction.get(orderRef),
          transaction.get(referenceRef)
        ]);
        if (!orderSnapshot.exists) {
          throw new Error('The pending payment order does not exist.');
        }

        const order = orderSnapshot.data();
        const existingReference = referenceSnapshot.exists ? referenceSnapshot.data() : null;
        if ((existingReference && existingReference.orderId !== orderId) ||
          (order.reference && order.reference !== reference)) {
          throw new Error('The Paystack reference is already assigned to another order.');
        }
        if (order.status !== 'initializing' &&
          !(order.status === 'pending' && order.reference === reference)) {
          throw new Error('The order is no longer awaiting payment initialization.');
        }

        transaction.set(referenceRef, {
          orderId,
          createdAt: existingReference ? existingReference.createdAt : fieldValue.serverTimestamp()
        });
        transaction.update(orderRef, {
          reference,
          status: 'pending',
          updatedAt: fieldValue.serverTimestamp()
        });
        return { ...order, reference, status: 'pending' };
      });
    },

    async markInitializationFailed(orderId) {
      return db.runTransaction(async transaction => {
        const orderRef = orders.doc(orderId);
        const orderSnapshot = await transaction.get(orderRef);
        if (!orderSnapshot.exists) return null;

        const order = orderSnapshot.data();
        if (order.status === 'initializing') {
          transaction.update(orderRef, {
            status: 'initialization_failed',
            updatedAt: fieldValue.serverTimestamp()
          });
          return { ...order, status: 'initialization_failed' };
        }
        return order;
      });
    },

    async getByReference(reference) {
      const referenceSnapshot = await references.doc(reference).get();
      if (!referenceSnapshot.exists) return null;

      const orderSnapshot = await orders.doc(referenceSnapshot.data().orderId).get();
      return orderSnapshot.exists ? orderSnapshot.data() : null;
    },

    async recordPaymentResult(reference, status, payment = {}) {
      return db.runTransaction(async transaction => {
        const referenceRef = references.doc(reference);
        const referenceSnapshot = await transaction.get(referenceRef);
        if (!referenceSnapshot.exists) return null;

        const orderRef = orders.doc(referenceSnapshot.data().orderId);
        const orderSnapshot = await transaction.get(orderRef);
        if (!orderSnapshot.exists) return null;

        const order = orderSnapshot.data();
        if (order.reference !== reference || order.status === 'paid') {
          return { ...order, duplicate: order.status === 'paid' };
        }
        if (!['paid', 'failed', 'abandoned', 'pending', 'review_required'].includes(status)) {
          throw new TypeError('Invalid payment state transition.');
        }
        if (status !== 'paid' &&
          ['failed', 'abandoned', 'review_required'].includes(order.status) &&
          status === 'pending') {
          return { ...order, duplicate: false };
        }

        const update = {
          status,
          updatedAt: fieldValue.serverTimestamp()
        };
        if (status === 'paid') {
          update.paidAt = fieldValue.serverTimestamp();
          update.payment = {
            transactionId: payment.transactionId || null,
            amount: payment.amount,
            currency: payment.currency,
            channel: payment.channel
          };
        }
        transaction.update(orderRef, update);
        return { ...order, ...update, duplicate: false };
      });
    }
  };
}

function getDefaultFirestoreOrderRepository() {
  if (defaultRepository) return defaultRepository;

  const projectId = process.env.FIREBASE_PROJECT_ID ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.GCLOUD_PROJECT ||
    process.env.GCP_PROJECT;
  if (!projectId) {
    const error = new Error('Set FIREBASE_PROJECT_ID before enabling Firestore-backed checkout.');
    error.code = 'FIRESTORE_NOT_CONFIGURED';
    throw error;
  }

  const { applicationDefault, getApps, initializeApp } = require('firebase-admin/app');
  const { FieldValue, getFirestore } = require('firebase-admin/firestore');
  const appName = 'ktimes-payment-orders';
  let firebaseApp = getApps().find(app => app.name === appName);
  if (!firebaseApp) {
    const options = { projectId };
    if (!process.env.FIRESTORE_EMULATOR_HOST) {
      options.credential = applicationDefault();
    }
    firebaseApp = initializeApp(options, appName);
  }

  defaultRepository = createFirestoreOrderRepository({
    db: getFirestore(firebaseApp),
    fieldValue: FieldValue
  });
  return defaultRepository;
}

module.exports = {
  createFirestoreOrderRepository,
  getDefaultFirestoreOrderRepository
};
