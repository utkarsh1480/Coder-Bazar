import {configureStore} from '@reduxjs/toolkit'
import authReducer from './slices/auth.slice.js'
import cartReducer from './slices/cart.slice.js'

export const store = configureStore({
    reducer :{
        auth : authReducer,
        cart : cartReducer,
    }
})