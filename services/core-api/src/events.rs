use serde::Serialize;
use uuid::Uuid;

// ── Producer ──────────────────────────────────────────────────────────────────

pub struct KafkaProducer {
    #[cfg(feature = "kafka")]
    inner: Option<rdkafka::producer::FutureProducer>,
    #[cfg(not(feature = "kafka"))]
    _brokers: String,
}

impl KafkaProducer {
    pub fn new(brokers: &str) -> Self {
        #[cfg(feature = "kafka")]
        {
            use rdkafka::{producer::FutureProducer, ClientConfig};
            let inner = ClientConfig::new()
                .set("bootstrap.servers", brokers)
                .set("message.timeout.ms", "5000")
                .set("queue.buffering.max.ms", "100")
                .create::<FutureProducer>()
                .map_err(|e| {
                    tracing::warn!(
                        error = %e,
                        brokers = %brokers,
                        "Kafka producer init failed — events will be dropped until Kafka is reachable"
                    );
                    e
                })
                .ok();
            Self { inner }
        }
        #[cfg(not(feature = "kafka"))]
        {
            tracing::info!(
                brokers = %brokers,
                "Built without kafka feature — Kafka events will be logged only"
            );
            Self { _brokers: brokers.to_string() }
        }
    }

    pub async fn publish<T: Serialize>(&self, topic: &str, key: &str, event: &T) {
        #[cfg(feature = "kafka")]
        {
            use rdkafka::producer::FutureRecord;
            use std::time::Duration;

            let producer = match &self.inner {
                Some(p) => p,
                None => {
                    tracing::warn!(topic = %topic, key = %key, "Kafka unavailable — event dropped");
                    return;
                }
            };

            let payload = match serde_json::to_string(event) {
                Ok(s) => s,
                Err(e) => {
                    tracing::error!(error = %e, topic = %topic, "Failed to serialize Kafka event");
                    return;
                }
            };

            let record = FutureRecord::to(topic).key(key).payload(&payload);
            match producer.send(record, Duration::from_secs(5)).await {
                Ok(_) => tracing::info!(
                    topic = %topic,
                    key = %key,
                    event = "kafka.published",
                    "Kafka message published"
                ),
                Err((e, _)) => tracing::error!(
                    topic = %topic,
                    key = %key,
                    error = %e,
                    event = "kafka.publish_failed",
                    "Kafka publish failed"
                ),
            }
        }
        #[cfg(not(feature = "kafka"))]
        {
            match serde_json::to_string(event) {
                Ok(payload) => tracing::info!(
                    topic = %topic,
                    key = %key,
                    payload = %payload,
                    "Kafka disabled — event logged"
                ),
                Err(e) => tracing::error!(
                    error = %e,
                    topic = %topic,
                    "Failed to serialize event payload"
                ),
            }
        }
    }
}

// ── Event types ───────────────────────────────────────────────────────────────

#[derive(Serialize)]
pub struct ProfileCompletedEvent {
    pub event_type: String,
    pub user_id: Uuid,
    pub timestamp: chrono::DateTime<chrono::Utc>,
}

impl ProfileCompletedEvent {
    pub fn new(user_id: Uuid) -> Self {
        Self {
            event_type: "user.profile_completed".to_string(),
            user_id,
            timestamp: chrono::Utc::now(),
        }
    }
}

#[derive(Serialize)]
pub struct ProfileUpdatedEvent {
    pub event_type: String,
    pub user_id: Uuid,
    pub timestamp: chrono::DateTime<chrono::Utc>,
}

impl ProfileUpdatedEvent {
    pub fn new(user_id: Uuid) -> Self {
        Self {
            event_type: "user.profile_updated".to_string(),
            user_id,
            timestamp: chrono::Utc::now(),
        }
    }
}

#[derive(Serialize)]
pub struct GoalMilestoneEvent {
    pub event_type: String,
    pub user_id: Uuid,
    pub goal_id: Uuid,
    pub goal_name: String,
    pub percent: u32,
    pub timestamp: chrono::DateTime<chrono::Utc>,
}

impl GoalMilestoneEvent {
    pub fn new(user_id: Uuid, goal_id: Uuid, goal_name: String, percent: u32) -> Self {
        Self {
            event_type: "goal.milestone".to_string(),
            user_id,
            goal_id,
            goal_name,
            percent,
            timestamp: chrono::Utc::now(),
        }
    }
}

// ── Tests ─────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn profile_completed_event_has_correct_type() {
        let id = Uuid::new_v4();
        let event = ProfileCompletedEvent::new(id);
        assert_eq!(event.event_type, "user.profile_completed");
        assert_eq!(event.user_id, id);
    }

    #[test]
    fn profile_updated_event_serializes() {
        let id = Uuid::new_v4();
        let event = ProfileUpdatedEvent::new(id);
        let json = serde_json::to_string(&event).unwrap();
        assert!(json.contains("user.profile_updated"));
        assert!(json.contains(&id.to_string()));
    }

    #[test]
    fn goal_milestone_event_has_correct_fields() {
        let user_id = Uuid::new_v4();
        let goal_id = Uuid::new_v4();
        let event = GoalMilestoneEvent::new(user_id, goal_id, "Home".to_string(), 50);
        assert_eq!(event.event_type, "goal.milestone");
        assert_eq!(event.percent, 50);
        assert_eq!(event.goal_name, "Home");
        let json = serde_json::to_string(&event).unwrap();
        assert!(json.contains("\"percent\":50"));
        assert!(json.contains("\"goal_name\":\"Home\""));
    }
}
