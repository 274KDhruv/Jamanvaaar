import React, { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, Users, Phone, Mail, User, Clock } from 'lucide-react'
import './BookingForm.css'

const initialFormData = {
  name: '',
  email: '',
  phone: '',
  date: '',
  guests: '1',
  message: '',
  consent: false,
  website: ''
}

const validationFieldLabels = {
  name: 'Full name',
  email: 'Email address',
  phone: 'Phone number',
  date: 'Preferred date',
  guests: 'Number of guests',
  message: 'Additional message',
  consent: 'Terms and privacy consent'
}

function getValidationMessage(errors) {
  if (!errors || typeof errors !== 'object' || Array.isArray(errors)) return ''

  const details = Object.entries(errors)
    .filter(([field, message]) =>
      Object.hasOwn(validationFieldLabels, field) && typeof message === 'string'
    )
    .map(([field, message]) => `${validationFieldLabels[field]}: ${message}`)

  return details.length > 0
    ? `Please correct the following: ${details.join(' ')}`
    : ''
}

const BookingForm = () => {
  const [formData, setFormData] = useState(initialFormData)
  const [submitted, setSubmitted] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const submissionInProgress = useRef(false)

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submissionInProgress.current) return

    submissionInProgress.current = true
    setIsSubmitting(true)
    setSubmitError('')

    try {
      const response = await fetch('/api/booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      })
      const result = await response.json().catch(() => null)

      if (!response.ok || result?.success !== true) {
        throw new Error(
          getValidationMessage(result?.errors) ||
          result?.message ||
          'We could not send your enquiry. Please try again.'
        )
      }

      setSubmitted(true)
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'We could not send your enquiry. Please try again.'
      )
    } finally {
      submissionInProgress.current = false
      setIsSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="booking-success fade-in">
        <div className="success-icon">✓</div>
        <h3>Booking Enquiry Sent</h3>
        <p>
          Thank you, {formData.name}. Your enquiry has been sent to our team. This is not a
          confirmed reservation; we will contact you to confirm availability.
        </p>
        <button
          onClick={() => {
            setFormData(initialFormData)
            setSubmitted(false)
          }}
          className="btn-primary"
        >
          Send Another Enquiry
        </button>
      </div>
    )
  }

  return (
    <div className="booking-form-container fade-in">
      <form className="booking-form" onSubmit={handleSubmit} aria-busy={isSubmitting}>
        <div className="form-group">
          <label><User size={16} /> Full Name</label>
          <input 
            type="text" 
            name="name" 
            placeholder="Enter your name" 
            required 
            value={formData.name}
            onChange={handleChange}
          />
        </div>

        <div className="booking-form-honeypot" aria-hidden="true">
          <label htmlFor="booking-website">Leave this field empty</label>
          <input
            id="booking-website"
            type="text"
            name="booking_reference_check"
            tabIndex="-1"
            autoComplete="off"
            readOnly
            value={formData.website}
            onChange={(e) => setFormData((current) => ({
              ...current,
              website: e.target.value
            }))}
          />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label><Mail size={16} /> Email Address</label>
            <input 
              type="email" 
              name="email" 
              placeholder="Enter your email" 
              required 
              value={formData.email}
              onChange={handleChange}
            />
          </div>
          <div className="form-group">
            <label><Phone size={16} /> Phone Number</label>
            <input 
              type="tel" 
              name="phone" 
              placeholder="Your mobile number" 
              required 
              value={formData.phone}
              onChange={handleChange}
            />
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label><Calendar size={16} /> Preferred Date</label>
            <input 
              type="date" 
              name="date" 
              required 
              value={formData.date}
              onChange={handleChange}
            />
          </div>
          <div className="form-group">
            <label><Users size={16} /> Number of Guests</label>
            <select 
              name="guests" 
              value={formData.guests}
              onChange={handleChange}
            >
              {[1,2,3,4,5,6,7,8].map(num => (
                <option key={num} value={num}>{num} {num === 1 ? 'Guest' : 'Guests'}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-group">
          <label>Special Requests / Message (Optional)</label>
          <textarea 
            name="message" 
            rows="4" 
            placeholder="Tell us about allergies or special occasions..."
            value={formData.message}
            onChange={handleChange}
          ></textarea>
        </div>

        <div className="checkbox-group">
          <input 
            type="checkbox" 
            id="terms-agree" 
            name="consent"
            required 
            checked={formData.consent}
            onChange={handleChange}
          />
          <label htmlFor="terms-agree">
            I agree to the <Link to="/terms" target="_blank" rel="noopener noreferrer">Terms & Conditions</Link> and <Link to="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</Link>
          </label>
        </div>

        {submitError && <p className="booking-error" role="alert">{submitError}</p>}

        <button type="submit" className="btn-primary btn-block" disabled={isSubmitting}>
          {isSubmitting ? 'Sending Enquiry...' : 'Send Booking Enquiry'}
        </button>
        <p className="form-note">
          <Clock size={12} /> Reservations are available Thursday, Friday, and Saturday. An enquiry
          does not confirm a reservation; we will contact you to confirm availability.
        </p>
      </form>
    </div>
  )
}

export default BookingForm
