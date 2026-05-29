use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use rand::Rng;

use crate::errors::AppError;

/// Generates a cryptographically random 6-digit OTP string.
pub fn generate_otp() -> String {
    let mut rng = rand::thread_rng();
    format!("{:06}", rng.gen_range(0..=999_999))
}

/// Hashes an OTP using Argon2id. Returns the PHC-format hash string.
pub fn hash_otp(otp: &str) -> Result<String, AppError> {
    let salt = SaltString::generate(&mut OsRng);
    let argon2 = Argon2::default();

    argon2
        .hash_password(otp.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| AppError::Internal(anyhow::anyhow!("OTP hash error: {}", e)))
}

/// Verifies an OTP against an Argon2id hash. Returns false (not an error) on mismatch.
pub fn verify_otp_hash(otp: &str, hash: &str) -> bool {
    let parsed_hash = match PasswordHash::new(hash) {
        Ok(h) => h,
        Err(_) => return false,
    };
    Argon2::default()
        .verify_password(otp.as_bytes(), &parsed_hash)
        .is_ok()
}

/// Returns true if the identifier looks like a phone number (10+ digits).
pub fn is_phone(identifier: &str) -> bool {
    let digit_count = identifier.chars().filter(|c| c.is_ascii_digit()).count();
    digit_count >= 10
        && identifier
            .chars()
            .all(|c| c.is_ascii_digit() || c == '+' || c == '-' || c == ' ')
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generated_otp_is_six_digits() {
        for _ in 0..100 {
            let otp = generate_otp();
            assert_eq!(otp.len(), 6, "OTP must be exactly 6 chars: {}", otp);
            assert!(
                otp.chars().all(|c| c.is_ascii_digit()),
                "OTP must be all digits: {}",
                otp
            );
        }
    }

    #[test]
    fn correct_otp_verifies() {
        let otp = "123456";
        let hash = hash_otp(otp).unwrap();
        assert!(verify_otp_hash(otp, &hash));
    }

    #[test]
    fn wrong_otp_does_not_verify() {
        let hash = hash_otp("123456").unwrap();
        assert!(!verify_otp_hash("654321", &hash));
    }

    #[test]
    fn invalid_hash_returns_false() {
        assert!(!verify_otp_hash("123456", "not-a-valid-hash"));
    }

    #[test]
    fn is_phone_identifies_indian_mobile() {
        assert!(is_phone("9876543210"));
        assert!(is_phone("+919876543210"));
        assert!(!is_phone("test@example.com"));
        assert!(!is_phone("12345")); // too short
    }
}
