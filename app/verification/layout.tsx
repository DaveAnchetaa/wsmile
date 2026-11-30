import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import React from 'react'
import { auth } from '../lib/auth'

async function layout({ children }: { children: React.ReactNode }) {
    const session = await auth.api.getSession({
        headers: await headers()
    })

    if (!session) {
        redirect('/')
    }

    if (!session.user.otp) {
        if (session.user.role === 'dentist') {
            redirect('/dentist/dashboard')
        } else if (session.user.role === 'admin') {
            redirect('/admin/dashboard')
        } else if (session.user.role === 'patient') {
            redirect('/patient/dashboard')
        } else {
            redirect('/account-approval')
        }
    }

    return (
        <div>
            {children}
        </div>
    )
}

export default layout
