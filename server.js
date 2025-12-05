// server.js - Đã chuẩn hóa cho Render & Environment Variables
require('dotenv').config();
const express = require('express');
const mysql = require('mysql2');
// Sử dụng biến môi trường cho Stripe Key
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY); 
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

// --- CẤU HÌNH QUAN TRỌNG 1: PHỤC VỤ FILE GIAO DIỆN (FRONTEND) ---
// Dòng này giúp Server biết tìm file index.html ở thư mục 'public'
app.use(express.static('public'));

// --- CẤU HÌNH QUAN TRỌNG 2: KẾT NỐI DATABASE BẰNG BIẾN MÔI TRƯỜNG ---
// Thay vì điền cứng, ta dùng process.env để lấy giá trị từ cài đặt của Render
const db = mysql.createConnection({
    host: process.env.DB_HOST,      // Host lấy từ Render
    user: process.env.DB_USER,      // User lấy từ Render
    password: process.env.DB_PASS,  // Pass lấy từ Render
    database: process.env.DB_NAME,  // Tên DB lấy từ Render
    port: 3306                      // Cổng mặc định của MySQL
});

// Kiểm tra kết nối để biết lỗi nếu có
db.connect(err => {
    if (err) {
        console.error('Lỗi kết nối MySQL:', err);
        return;
    }
    console.log('Đã kết nối thành công với MySQL trên Cloud!');
});

// --- CÁC API XỬ LÝ BÁN HÀNG ---

// 1. API Lấy danh sách sản phẩm
app.get('/api/products', (req, res) => {
    db.query('SELECT id, name, type, price, description FROM products', (err, results) => {
        if (err) return res.status(500).send(err);
        res.json(results);
    });
});

// 2. API Tạo giao dịch thanh toán (Payment Intent)
app.post('/api/create-payment-intent', async (req, res) => {
    const { productId } = req.body;

    db.query('SELECT price FROM products WHERE id = ?', [productId], async (err, results) => {
        if (results.length === 0) return res.status(404).json({ error: 'Not found' });
        
        const product = results[0];

        try {
            const paymentIntent = await stripe.paymentIntents.create({
                amount: Math.round(product.price * 100),
                currency: 'usd',
                metadata: { product_id: productId } 
            });

            res.send({ clientSecret: paymentIntent.client_secret });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });
});

// 3. API Trả link download sau khi thanh toán xong
app.post('/api/get-download-link', async (req, res) => {
    const { paymentIntentId, productId } = req.body;

    try {
        const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

        if (paymentIntent.status === 'succeeded') {
            db.query('SELECT download_link FROM products WHERE id = ?', [productId], (err, results) => {
                if (err) return res.status(500).send(err);
                if (results.length > 0) {
                    res.json({ success: true, link: results[0].download_link });
                } else {
                    res.status(404).json({ success: false, message: "Link not found" });
                }
            });
        } else {
            res.status(400).json({ success: false, message: "Thanh toán chưa hoàn tất" });
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// --- CẤU HÌNH QUAN TRỌNG 3: PORT ---
// Render sẽ tự cấp PORT, nếu chạy máy nhà thì dùng 3000
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server đang chạy trên port ${PORT}`));
