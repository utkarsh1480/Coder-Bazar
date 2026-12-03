import express from 'express'
import authRouter from '../auth/auth.routes.js'
import userRouter from '../user/user.route.js';
import categoryRouter from '../category/category.route.js';
import listingRouter from '../listings/listing.routes.js';
import favrouteRouter from '../favorites/favorites.route.js';
import conversationRouter from '../conversations/conversations.routes.js';
import storageRouter from '../storage/storage.routes.js';
import cartRouter from '../cart/cart.route.js';
import addressRouter from '../addresses/address.route.js';
import checkoutRouter from '../checkout/checkout.route.js';

const router = express.Router();


/**
 *@route /api/auth
 8@description all Auth Router
 *access public 
 */
 router.use('/auth', authRouter)

/** 
 *@route /api/user/update-Profile
 @description update user profile
 @access public
 */

 router.use('/user', userRouter)


 /**
  * @route /api/category/get-All-category
  * @description get all category
  * @access public
  */

 router.use('/categories',categoryRouter)


 /**
  * @route /api/listing/createListing
  * @description create new listing 
  * @access public
  */
 
 router.use('/listing', listingRouter);

 /**
  * @route /api/favrourite
  * @description favourite related routes
  * @access public 
  */

 router.use('/favourite', favrouteRouter)


 /**
 * @route /api/conversation/
 * @description Conversation between user and router 
 */

 router.use('/conversations', conversationRouter)
 router.use('/storage', storageRouter)

 /**
  * @route /api/cart
  * @description Cart management routes
  * @access Private
  */
 router.use('/cart', cartRouter)

 /**
  * @route /api/addresses
  * @description Address management routes
  * @access Private
  */
 router.use('/addresses', addressRouter)

 /**
  * @route /api/checkout
  * @description Checkout preview and confirm routes
  * @access Private
  */
 router.use('/checkout', checkoutRouter)

export default router;