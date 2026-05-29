pub struct NotificationContent {
    pub title: String,
    pub body: String,
    pub notification_type: String,
}

impl NotificationContent {
    pub fn login(device: Option<&str>) -> Self {
        let device_str = device.unwrap_or("a new device");
        Self {
            title: "New Login Detected".to_string(),
            body: format!("Your account was accessed from {}. Not you? Secure your account now.", device_str),
            notification_type: "login".to_string(),
        }
    }

    pub fn goal_milestone(goal_name: &str, percent: u32) -> Self {
        Self {
            title: format!("Goal Milestone: {}%", percent),
            body: format!("You've reached {}% of your goal \"{}\"! Keep it up.", percent, goal_name),
            notification_type: "goal_milestone".to_string(),
        }
    }

    pub fn goal_achieved(goal_name: &str) -> Self {
        Self {
            title: "Goal Achieved!".to_string(),
            body: format!("Congratulations! You've fully funded your goal \"{}\".", goal_name),
            notification_type: "goal_achieved".to_string(),
        }
    }

    pub fn payment_success(amount: &str, description: &str) -> Self {
        Self {
            title: "Payment Successful".to_string(),
            body: format!("Your payment of ₹{} for {} was successful.", amount, description),
            notification_type: "payment_success".to_string(),
        }
    }

    pub fn payment_failed(amount: &str, description: &str) -> Self {
        Self {
            title: "Payment Failed".to_string(),
            body: format!("Your payment of ₹{} for {} could not be processed. Please retry.", amount, description),
            notification_type: "payment_failed".to_string(),
        }
    }

    pub fn new_recommendation(title: &str) -> Self {
        Self {
            title: "New Recommendation".to_string(),
            body: format!("Your AI advisor has a new suggestion for you: {}.", title),
            notification_type: "recommendation".to_string(),
        }
    }

    pub fn market_alert(index: &str, change_pct: f64) -> Self {
        let direction = if change_pct >= 0.0 { "up" } else { "down" };
        let abs_pct = change_pct.abs();
        Self {
            title: format!("{} Alert", index),
            body: format!("{} is {} {:.2}% today.", index, direction, abs_pct),
            notification_type: "market_alert".to_string(),
        }
    }
}
