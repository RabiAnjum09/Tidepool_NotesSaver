
pipeline {
    agent any

    options {
        timestamps()
    }

    stages {
        stage('Checkout Application') {
            steps {
                checkout scm
                script {
                    env.COMMIT_EMAIL = sh(
                        script: 'git log -1 --format=%ae',
                        returnStdout: true
                    ).trim()

                    echo "Commit author email: ${env.COMMIT_EMAIL}"
                }
            }
        }

        stage('Deploy Application') {
            steps {
                sh '''
                    set -e

                    cp -a backend/server.js backend/package.json backend/package-lock.json /home/ubuntu/tidepool/backend/

                    cp -a frontend/. /home/ubuntu/tidepool/frontend/

                    sudo /usr/bin/systemctl restart tidepool

                    sleep 3

                    curl --fail http://127.0.0.1:3000
                '''
            }
        }

        stage('Checkout Selenium Tests') {
            steps {
                dir('selenium-tests') {
                    git branch: 'main',
                        url: 'https://github.com/RabiAnjum09/Tidepool-selenium-tests.git'
                }
            }
        }

        stage('Build Docker Test Image') {
            steps {
                dir('selenium-tests') {
                    sh 'docker build -t tidepool-selenium-tests:latest .'
                }
            }
        }

        stage('Run Selenium Tests') {
            steps {
                sh '''
                    docker run --rm \
                    --add-host=host.docker.internal:host-gateway \
                    -e BASE_URL=http://host.docker.internal:3000 \
                    tidepool-selenium-tests:latest
                '''
            }
        }
    }

    post {
        always {
            script {
                if (env.COMMIT_EMAIL?.trim()) {
                    try {
                        emailext(
                            to: env.COMMIT_EMAIL,
                            subject: "Tidepool Pipeline: ${currentBuild.currentResult}",
                            body: """
Hello,

Your Tidepool application repository commit has been processed.

Build: ${env.BUILD_NUMBER}
Result: ${currentBuild.currentResult}
Commit author email: ${env.COMMIT_EMAIL}

Jenkins build: ${env.BUILD_URL}

Regards,
Tidepool DevOps Pipeline
""",
                            attachLog: true
                        )
                    } catch (err) {
                        echo "Email notification could not be sent: ${err}"
                    }
                }
            }
        }
    }
}
