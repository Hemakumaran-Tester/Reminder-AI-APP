const router       = require('express').Router();
const authController = require('../controllers/authController');

router.post('/send-otp',       authController.sendOtp);
router.post('/verify-otp',     authController.verifyOtp);
router.get('/verify-token',    authController.verifyToken);
router.get('/check-mobile/:mobile', authController.checkMobile);
router.post('/update-fcm',     authController.updateFcm);
router.post('/clear-fcm',      authController.clearFcm);

module.exports = router;