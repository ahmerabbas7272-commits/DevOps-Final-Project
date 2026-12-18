# Source this file, then: metadata instance-id
# Stops printing commands, so the metadata token stays out of the build log.
set +x
metadata() {
  token=$(curl -fsX PUT http://169.254.169.254/latest/api/token -H 'X-aws-ec2-metadata-token-ttl-seconds: 60') &&
    curl -fs -H "X-aws-ec2-metadata-token: $token" "http://169.254.169.254/latest/meta-data/$1"
}
