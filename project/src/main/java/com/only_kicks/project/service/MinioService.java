package com.only_kicks.project.service;

import com.only_kicks.project.dto.PresignedUrlResponseDto;
import io.minio.BucketExistsArgs;
import io.minio.CopyObjectArgs;
import io.minio.CopySource;
import io.minio.GetPresignedObjectUrlArgs;
import io.minio.MakeBucketArgs;
import io.minio.MinioClient;
import io.minio.RemoveObjectArgs;
import io.minio.SetBucketLifecycleArgs;
import io.minio.SetBucketPolicyArgs;
import io.minio.http.Method;
import io.minio.messages.Expiration;
import io.minio.messages.LifecycleConfiguration;
import io.minio.messages.LifecycleRule;
import io.minio.messages.RuleFilter;
import io.minio.messages.Status;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.time.ZonedDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@Service
@Slf4j
public class MinioService {

    private static final String TEMP_PREFIX = "temp/";
    private static final Set<String> ALLOWED_IMAGE_EXTENSIONS = Set.of(".jpg", ".jpeg", ".png", ".webp", ".gif");

    @Value("${minio.url}")
    private String minioUrl;

    @Value("${minio.access-key}")
    private String accessKey;

    @Value("${minio.secret-key}")
    private String secretKey;

    @Value("${minio.bucket-name}")
    private String bucketName;

    private MinioClient minioClient;

    @PostConstruct
    public void init() {
        try {
            minioClient = MinioClient.builder()
                    .endpoint(minioUrl)
                    .credentials(accessKey, secretKey)
                    .build();

            boolean exists = minioClient.bucketExists(
                    BucketExistsArgs.builder().bucket(bucketName).build()
            );

            if (!exists) {
                minioClient.makeBucket(
                        MakeBucketArgs.builder().bucket(bucketName).build()
                );
                log.info("Created MinIO bucket: {}", bucketName);

                // Set public read policy so uploaded images can be fetched directly via HTTP GET
                String policy = """
                        {
                          "Version": "2012-10-17",
                          "Statement": [
                            {
                              "Effect": "Allow",
                              "Principal": "*",
                              "Action": ["s3:GetObject"],
                              "Resource": ["arn:aws:s3:::%s/*"]
                            }
                          ]
                        }
                        """.formatted(bucketName);

                minioClient.setBucketPolicy(
                        SetBucketPolicyArgs.builder().bucket(bucketName).config(policy).build()
                );
                log.info("Public read policy applied to bucket: {}", bucketName);
            }

            configureTempCleanupLifecycle();
        } catch (Exception e) {
            log.error("Failed to initialize MinIO bucket {}: {}", bucketName, e.getMessage());
        }
    }

    private void configureTempCleanupLifecycle() {
        try {
            LifecycleRule tempCleanupRule = new LifecycleRule(
                    Status.ENABLED,
                    null,
                    new Expiration((ZonedDateTime) null, 1, null),
                    new RuleFilter(TEMP_PREFIX),
                    "expire-temp-uploads",
                    null,
                    null,
                    null
            );

            minioClient.setBucketLifecycle(
                    SetBucketLifecycleArgs.builder()
                            .bucket(bucketName)
                            .config(new LifecycleConfiguration(List.of(tempCleanupRule)))
                            .build()
            );
            log.info("Applied MinIO lifecycle rule to auto-expire orphan objects under '{}' after 1 day", TEMP_PREFIX);
        } catch (Exception e) {
            log.warn("Could not apply MinIO lifecycle rule for '{}': {}", TEMP_PREFIX, e.getMessage());
        }
    }

    public PresignedUrlResponseDto generatePresignedUploadUrl(String originalFilename) {
        String extension = "";
        if (originalFilename != null && originalFilename.contains(".")) {
            extension = originalFilename.substring(originalFilename.lastIndexOf(".")).toLowerCase(Locale.ROOT);
        }

        if (!ALLOWED_IMAGE_EXTENSIONS.contains(extension)) {
            throw new IllegalArgumentException("Podržani formati slika su: JPG, JPEG, PNG, WEBP i GIF.");
        }

        try {
            String objectKey = TEMP_PREFIX + UUID.randomUUID() + extension;

            String presignedUrl = minioClient.getPresignedObjectUrl(
                    GetPresignedObjectUrlArgs.builder()
                            .method(Method.PUT)
                            .bucket(bucketName)
                            .object(objectKey)
                            .expiry(15, TimeUnit.MINUTES)
                            .build()
            );

            String fileUrl = buildFileUrl(objectKey);

            return PresignedUrlResponseDto.builder()
                    .uploadUrl(presignedUrl)
                    .fileUrl(fileUrl)
                    .objectKey(objectKey)
                    .build();
        } catch (Exception e) {
            log.error("Error generating presigned URL: {}", e.getMessage(), e);
            throw new RuntimeException("Neuspešno generisanje linka za upload slike: " + e.getMessage());
        }
    }

    /**
     * Promotes a temporary uploaded object (temp/<uuid>.ext) into a permanent folder (e.g. profiles/<uuid>.ext)
     * and deletes the temporary copy so no orphan object remains.
     */
    public String promoteTempObject(String fileUrl, String targetFolder) {
        String objectKey = extractObjectKey(fileUrl);
        if (objectKey == null || !objectKey.startsWith(TEMP_PREFIX)) {
            return fileUrl;
        }

        String fileName = objectKey.substring(TEMP_PREFIX.length());
        String targetKey = targetFolder + "/" + fileName;

        try {
            minioClient.copyObject(
                    CopyObjectArgs.builder()
                            .bucket(bucketName)
                            .object(targetKey)
                            .source(CopySource.builder()
                                    .bucket(bucketName)
                                    .object(objectKey)
                                    .build())
                            .build()
            );

            minioClient.removeObject(
                    RemoveObjectArgs.builder()
                            .bucket(bucketName)
                            .object(objectKey)
                            .build()
            );

            log.info("Promoted MinIO object '{}' -> '{}'", objectKey, targetKey);
            return buildFileUrl(targetKey);
        } catch (Exception e) {
            log.error("Failed to promote MinIO temp object '{}': {}", objectKey, e.getMessage(), e);
            throw new IllegalArgumentException("Profilna slika nije pronađena na storage-u. Molimo pokušajte ponovo.");
        }
    }

    public void deleteObjectByUrl(String fileUrl) {
        String objectKey = extractObjectKey(fileUrl);
        if (objectKey == null) {
            return;
        }
        try {
            minioClient.removeObject(
                    RemoveObjectArgs.builder()
                            .bucket(bucketName)
                            .object(objectKey)
                            .build()
            );
            log.info("Deleted MinIO object: {}", objectKey);
        } catch (Exception e) {
            log.warn("Failed to delete MinIO object '{}': {}", objectKey, e.getMessage());
        }
    }

    /**
     * Asynchronously removes multiple MinIO objects (e.g. after sneaker edit/delete commit or rollback)
     * so BLOB cleanup never blocks the main HTTP request thread.
     */
    @Async
    public void deleteObjectsByUrlsAsync(Collection<String> fileUrls) {
        if (fileUrls == null || fileUrls.isEmpty()) {
            return;
        }
        for (String url : fileUrls) {
            deleteObjectByUrl(url);
        }
    }

    public boolean isTempObjectUrl(String fileUrl) {
        String objectKey = extractObjectKey(fileUrl);
        return objectKey != null && objectKey.startsWith(TEMP_PREFIX);
    }

    private String buildFileUrl(String objectKey) {
        return String.format("%s/%s/%s", minioUrl, bucketName, objectKey);
    }

    private String extractObjectKey(String fileUrl) {
        if (fileUrl == null || fileUrl.isBlank()) {
            return null;
        }
        String prefix = String.format("%s/%s/", minioUrl, bucketName);
        if (!fileUrl.startsWith(prefix)) {
            return null;
        }
        String key = fileUrl.substring(prefix.length());
        return key.isBlank() ? null : key;
    }
}
