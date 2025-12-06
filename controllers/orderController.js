const Order = require('../models/Order');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

exports.createOrder = async (req, res) => {
    try {
        const { shippingAddress, paymentMethod } = req.body;

        const cart = await Cart.findOne({ user: req.user._id }).populate('items.product');

        if (!cart || cart.items.length === 0) {
            return res.status(400).json({ success: false, message: 'Cart is empty' });
        }

        // Check stock availability
        for (const item of cart.items) {
            if (item.product.stock < item.quantity) {
                return res.status(400).json({ 
                    success: false, 
                    message: `Insufficient stock for ${item.product.name}` 
                });
            }
        }

        const taxRate = 0.1; // 10% tax
        const shippingPrice = cart.totalPrice > 100 ? 0 : 10;
        const taxPrice = cart.totalPrice * taxRate;
        const totalPrice = cart.totalPrice + taxPrice + shippingPrice;

        const order = new Order({
            user: req.user._id,
            items: cart.items.map(item => ({
                product: item.product._id,
                name: item.product.name,
                quantity: item.quantity,
                price: item.price
            })),
            shippingAddress,
            paymentMethod,
            totalPrice,
            taxPrice,
            shippingPrice
        });

        await order.save();

        // Update product stock
        for (const item of cart.items) {
            await Product.findByIdAndUpdate(item.product._id, {
                $inc: { stock: -item.quantity }
            });
        }

        // Clear cart
        cart.items = [];
        await cart.save();

        res.status(201).json({ 
            success: true, 
            message: 'Order created successfully', 
            order 
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.processPayment = async (req, res) => {
    try {
        const { orderId, token } = req.body;

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        if (order.user.toString() !== req.user._id.toString()) {
            return res.status(403).json({ success: false, message: 'Not authorized' });
        }

        // Process payment with Stripe
        const charge = await stripe.charges.create({
            amount: Math.round(order.totalPrice * 100), // Convert to cents
            currency: 'usd',
            source: token,
            description: `Order ${order._id}`
        });

        order.isPaid = true;
        order.paidAt = Date.now();
        order.paymentResult = {
            id: charge.id,
            status: charge.status,
            updateTime: charge.created,
            email: charge.billing_details.email
        };
        order.status = 'processing';

        await order.save();

        res.json({ 
            success: true, 
            message: 'Payment processed successfully', 
            order 
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getMyOrders = async (req, res) => {
    try {
        const orders = await Order.find({ user: req.user._id })
            .populate('items.product', 'name images')
            .sort({ createdAt: -1 });

        res.json({ success: true, orders });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getOrderById = async (req, res) => {
    try {
        const order = await Order.findById(req.params.id)
            .populate('user', 'name email')
            .populate('items.product', 'name images');

        if (!order) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        if (order.user._id.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Not authorized' });
        }

        res.json({ success: true, order });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
